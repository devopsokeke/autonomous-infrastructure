output "application_name" {
  description = "Application name"
  value       = var.app_name
}

output "deployment_environment" {
  description = "Deployment environment"
  value       = var.environment
}

output "configuration_file" {
  description = "Path to the generated configuration file"
  value       = module.application_config.config_file_path
}

output "configuration_file_id" {
  description = "Unique identifier of the generated configuration file"
  value       = module.application_config.config_file_id
}
