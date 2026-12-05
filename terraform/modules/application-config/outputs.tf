
output "config_content" {
  description = "Application configuration content"
  value = join("\n", [
    "Application: ${var.app_name}",
    "Environment: ${var.environment}",
    "Platform: Autonomous Infrastructure Platform"
  ])
}

output "config_id" {
  description = "Unique identifier of the configuration data"
  value       = terraform_data.config.id
}
