terraform {
  backend "s3" {
    bucket               = "aip-terraform-state-2026-learn"
    key                  = "aip/local-lab/terraform.tfstate"
    region               = "us-east-1"
    encrypt              = true
    use_lockfile         = true
    workspace_key_prefix = "workspaces"
  }
}

module "application_config" {
  source = "../modules/application-config"

  app_name    = var.app_name
  environment = var.environment
}
