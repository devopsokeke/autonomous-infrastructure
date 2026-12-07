terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  backend "s3" {
    bucket               = "aip-terraform-state-2026-learn"
    key                  = "aip/local-lab/terraform.tfstate"
    region               = "us-east-1"
    encrypt              = true
    use_lockfile         = true
    workspace_key_prefix = "workspaces"
  }
}

provider "aws" {
  region = "us-east-1"
}

module "application_config" {
  source = "../modules/application-config"

  app_name    = var.app_name
  environment = var.environment
}

module "networking" {
  source = "../modules/networking"

  project_name = var.app_name
  environment  = var.environment
  vpc_cidr     = var.vpc_cidr

  availability_zones = var.availability_zones

  public_subnet_cidrs  = var.public_subnet_cidrs
  private_subnet_cidrs = var.private_subnet_cidrs
}

module "load_balancer" {
  source = "../modules/load-balancer"

  project_name = var.app_name
  environment  = var.environment

  vpc_id                = module.networking.vpc_id
  public_subnet_ids     = module.networking.public_subnet_ids
  alb_security_group_id = module.networking.alb_security_group_id

  access_logs_bucket = module.alb_logging.bucket_name
  access_logs_prefix = var.environment

  depends_on = [module.alb_logging]
}

module "alb_logging" {
  source = "../modules/alb-logging"

  bucket_name = "aip-alb-logs-407404299913-${var.environment}"

  project_name = var.app_name
  environment  = var.environment

  log_retention_days = 90
}
