output "config_file_path" {
  description = "Path to the generated application configuration file"
  value       = local_file.config.filename
}

output "config_file_id" {
  description = "Unique identifier of the generated configuration file"
  value       = local_file.config.id
}
