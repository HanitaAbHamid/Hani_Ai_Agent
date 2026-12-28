output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "aks_cluster_name" {
  value = module.aks.cluster_name
}

output "acr_name" {
  value = azurerm_container_registry.main.name
}

output "acr_login_server" {
  value = azurerm_container_registry.main.login_server
}

output "github_actions_client_id" {
  value = azurerm_user_assigned_identity.github_actions.client_id
}

output "github_actions_subject" {
  value = azurerm_federated_identity_credential.github_actions.subject
}

output "bootstrap_email" {
  value = var.bootstrap_email
}

output "postgres_server_fqdn" {
  value = module.postgres.fqdn
}

output "database_url" {
  value     = "postgresql+psycopg://${module.postgres.administrator_login}:${random_password.postgres.result}@${module.postgres.fqdn}:5432/hani?sslmode=require"
  sensitive = true
}

output "jwt_secret" {
  value     = random_password.jwt_secret.result
  sensitive = true
}

output "credential_encryption_key" {
  value     = random_id.credential_key.b64_std
  sensitive = true
}

output "bootstrap_password" {
  value     = random_password.bootstrap.result
  sensitive = true
}
