output "resource_group_name" {
  value = azurerm_resource_group.japan.name
}

output "aks_cluster_name" {
  value = module.aks.cluster_name
}

output "acr_name" {
  value = data.azurerm_container_registry.existing.name
}

output "acr_login_server" {
  value = data.azurerm_container_registry.existing.login_server
}

output "github_actions_client_id" {
  value = azurerm_user_assigned_identity.github_actions.client_id
}

output "japan_vnet_name" {
  value = azurerm_virtual_network.japan.name
}
