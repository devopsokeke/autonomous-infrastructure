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
