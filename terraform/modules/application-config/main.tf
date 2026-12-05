resource "terraform_data" "config" {
  input = {
    application = var.app_name
    environment = var.environment
    platform    = "Autonomous Infrastructure Platform"
  }
}
