resource "local_file" "config" {
  filename = "${var.output_directory}/${var.app_name}-${var.environment}.txt"
  content  = <<-EOT
    Application: ${var.app_name}
    Environment: ${var.environment}
    Platform: Autonomous Infrastructure Platform
  EOT

  file_permission = "0644"
}
