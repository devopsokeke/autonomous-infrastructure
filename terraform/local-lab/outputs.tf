output "application_name" {
  description = "Application name"
  value       = var.app_name
}

output "deployment_environment" {
  description = "Deployment environment"
  value       = var.environment
}

output "configuration_content" {
  description = "Application configuration content"
  value       = module.application_config.config_content
}

output "configuration_id" {
  description = "Unique identifier of the configuration data"
  value       = module.application_config.config_id
}
