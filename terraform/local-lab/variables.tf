variable "app_name" {
  description = "Name of the application managed by Terraform"
  type        = string
  default     = "autonomous-infrastructure-platform"
}
variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "development"
}
variable "vpc_cidr" {
  description = "CIDR block for the AIP VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "AWS Availability Zone IDs for the network"
  type        = list(string)
  default     = ["use1-az1", "use1-az2"]
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for development public subnets"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "CIDR blocks for development private subnets"
  type        = list(string)
  default     = ["10.0.11.0/24", "10.0.12.0/24"]
}
