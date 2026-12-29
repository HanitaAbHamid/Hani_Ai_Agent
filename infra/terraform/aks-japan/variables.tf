variable "subscription_id" {
  type = string
}

variable "tenant_id" {
  type = string
}

variable "operator_object_id" {
  type = string
}

variable "existing_resource_group_name" {
  description = "East Asia resource group containing the existing database and VNet."
  type        = string
}

variable "existing_vnet_name" {
  description = "East Asia VNet to peer with the Japan East application VNet."
  type        = string
}

variable "existing_postgres_dns_zone_name" {
  description = "Private DNS zone linked to the existing PostgreSQL server."
  type        = string
}

variable "existing_acr_name" {
  description = "Container registry reused by the Japan East cluster."
  type        = string
}

variable "github_repository" {
  type    = string
  default = "HanitaAbHamid/Hani_Ai_Agent"
}

variable "github_owner_id" {
  type    = string
  default = "49668155"
}

variable "github_repository_id" {
  type    = string
  default = "1513531371"
}

variable "github_branch" {
  type    = string
  default = "main"
}

variable "environment" {
  type    = string
  default = "dev"

  validation {
    condition     = can(regex("^[a-z][a-z0-9]{1,5}$", var.environment))
    error_message = "Use 2–6 lowercase letters or digits, starting with a letter."
  }
}

variable "location" {
  type    = string
  default = "japaneast"
}

variable "aks_vm_size" {
  type    = string
  default = "Standard_D2as_v4"
}

variable "aks_zones" {
  type    = list(string)
  default = ["2"]
}

variable "vnet_address_space" {
  type    = list(string)
  default = ["10.43.0.0/16"]
}

variable "aks_subnet_prefixes" {
  type    = list(string)
  default = ["10.43.0.0/22"]
}
