terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
  }
}

provider "local" {}

module "application_config" {
  source = "../modules/application-config"

  app_name         = var.app_name
  environment      = var.environment
  output_directory = path.module
}

moved {
  from = local_file.aip_config
  to   = module.application_config.local_file.config
}
