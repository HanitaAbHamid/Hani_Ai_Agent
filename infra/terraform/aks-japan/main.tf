locals {
  github_owner     = split("/", var.github_repository)[0]
  github_repo_name = split("/", var.github_repository)[1]
  common_tags = {
    Application = "Hani AI Agent"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "random_string" "suffix" {
  length  = 6
  lower   = true
  upper   = false
  numeric = true
  special = false
}

data "azurerm_virtual_network" "eastasia" {
  name                = var.existing_vnet_name
  resource_group_name = var.existing_resource_group_name
}

data "azurerm_private_dns_zone" "postgres" {
  name                = var.existing_postgres_dns_zone_name
  resource_group_name = var.existing_resource_group_name
}

data "azurerm_container_registry" "existing" {
  name                = var.existing_acr_name
  resource_group_name = var.existing_resource_group_name
}

resource "azurerm_resource_group" "japan" {
  name     = "rg-hani-${var.environment}-jp-${random_string.suffix.result}"
  location = var.location
  tags     = local.common_tags
}

resource "azurerm_virtual_network" "japan" {
  name                = "vnet-hani-${var.environment}-jp-${random_string.suffix.result}"
  location            = azurerm_resource_group.japan.location
  resource_group_name = azurerm_resource_group.japan.name
  address_space       = var.vnet_address_space
  tags                = local.common_tags
}

resource "azurerm_subnet" "aks" {
  name                 = "snet-aks"
  resource_group_name  = azurerm_resource_group.japan.name
  virtual_network_name = azurerm_virtual_network.japan.name
  address_prefixes     = var.aks_subnet_prefixes
}

module "aks" {
  source = "../modules/aks"

  name                = "aks-hani-${var.environment}-jp-${random_string.suffix.result}"
  location            = azurerm_resource_group.japan.location
  resource_group_name = azurerm_resource_group.japan.name
  subnet_id           = azurerm_subnet.aks.id
  tenant_id           = var.tenant_id
  vm_size             = var.aks_vm_size
  zones               = var.aks_zones
  tags                = local.common_tags
}

resource "azurerm_virtual_network_peering" "japan_to_eastasia" {
  name                         = "peer-japan-to-eastasia"
  resource_group_name          = azurerm_resource_group.japan.name
  virtual_network_name         = azurerm_virtual_network.japan.name
  remote_virtual_network_id    = data.azurerm_virtual_network.eastasia.id
  allow_virtual_network_access = true
  allow_forwarded_traffic      = false
  allow_gateway_transit        = false
  use_remote_gateways          = false
}

resource "azurerm_virtual_network_peering" "eastasia_to_japan" {
  name                         = "peer-eastasia-to-japan-${random_string.suffix.result}"
  resource_group_name          = data.azurerm_virtual_network.eastasia.resource_group_name
  virtual_network_name         = data.azurerm_virtual_network.eastasia.name
  remote_virtual_network_id    = azurerm_virtual_network.japan.id
  allow_virtual_network_access = true
  allow_forwarded_traffic      = false
  allow_gateway_transit        = false
  use_remote_gateways          = false
}

resource "azurerm_private_dns_zone_virtual_network_link" "postgres" {
  name                  = "link-hani-japan-${random_string.suffix.result}"
  resource_group_name   = data.azurerm_private_dns_zone.postgres.resource_group_name
  private_dns_zone_name = data.azurerm_private_dns_zone.postgres.name
  virtual_network_id    = azurerm_virtual_network.japan.id
  registration_enabled  = false
  tags                  = local.common_tags
}

resource "azurerm_user_assigned_identity" "github_actions" {
  name                = "id-hani-${var.environment}-jp-github-${random_string.suffix.result}"
  resource_group_name = azurerm_resource_group.japan.name
  location            = azurerm_resource_group.japan.location
  tags                = local.common_tags
}

resource "azurerm_federated_identity_credential" "github_actions" {
  name                = "github-hani-${var.environment}-jp"
  resource_group_name = azurerm_resource_group.japan.name
  parent_id           = azurerm_user_assigned_identity.github_actions.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = "https://token.actions.githubusercontent.com"
  subject             = "repo:${local.github_owner}@${var.github_owner_id}/${local.github_repo_name}@${var.github_repository_id}:ref:refs/heads/${var.github_branch}"
}

resource "azurerm_role_assignment" "acr_pull" {
  scope                = data.azurerm_container_registry.existing.id
  role_definition_name = "AcrPull"
  principal_id         = module.aks.kubelet_identity_object_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "github_acr_push" {
  scope                = data.azurerm_container_registry.existing.id
  role_definition_name = "AcrPush"
  principal_id         = azurerm_user_assigned_identity.github_actions.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "github_aks_user" {
  scope                = module.aks.cluster_id
  role_definition_name = "Azure Kubernetes Service Cluster User Role"
  principal_id         = azurerm_user_assigned_identity.github_actions.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "github_aks_admin" {
  scope                = "${module.aks.cluster_id}/namespaces/hani"
  role_definition_name = "Azure Kubernetes Service RBAC Admin"
  principal_id         = azurerm_user_assigned_identity.github_actions.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "operator_aks_user" {
  scope                = module.aks.cluster_id
  role_definition_name = "Azure Kubernetes Service Cluster User Role"
  principal_id         = var.operator_object_id
  principal_type       = "User"
}

resource "azurerm_role_assignment" "operator_aks_admin" {
  scope                = module.aks.cluster_id
  role_definition_name = "Azure Kubernetes Service RBAC Cluster Admin"
  principal_id         = var.operator_object_id
  principal_type       = "User"
}
