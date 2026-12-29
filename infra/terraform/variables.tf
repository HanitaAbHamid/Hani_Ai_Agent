variable "subscription_id" {
  description = "Azure for Students subscription ID."
  type        = string
}

variable "tenant_id" {
  description = "Microsoft Entra tenant ID for the selected Azure subscription."
  type        = string
}

variable "operator_object_id" {
  description = "Entra object ID of the signed-in developer who will use kubectl."
  type        = string
}

variable "github_repository" {
  description = "GitHub repository in owner/name form for workload identity federation."
  type        = string
  default     = "HanitaAbHamid/Hani_Ai_Agent"
}

variable "github_owner_id" {
  description = "Numeric GitHub owner ID used in the repository's immutable OIDC subject."
  type        = string
  default     = "49668155"
}

variable "github_repository_id" {
  description = "Numeric GitHub repository ID used in its immutable OIDC subject."
  type        = string
  default     = "1513531371"
}

variable "github_branch" {
  description = "Only this branch can exchange a GitHub OIDC token for the deployment identity."
  type        = string
  default     = "main"
}

variable "location" {
  description = "Azure region. East Asia has an eligible D-series AKS system-node SKU for this subscription."
  type        = string
  default     = "eastasia"
}

variable "environment" {
  description = "Short name used to isolate this Hani deployment."
  type        = string
  default     = "dev"

  validation {
    condition     = can(regex("^[a-z][a-z0-9]{1,5}$", var.environment))
    error_message = "Use 2–6 lowercase letters or digits, starting with a letter."
  }
}

variable "aks_vm_size" {
  description = "AKS system node VM size. B-series is not supported for AKS system pools."
  type        = string
  default     = "Standard_D2as_v4"
}

variable "aks_zones" {
  description = "Optional availability zones for the AKS system node pool."
  type        = list(string)
  default     = null
}

variable "bootstrap_email" {
  description = "Email for the initial Hani administrator account."
  type        = string
}
