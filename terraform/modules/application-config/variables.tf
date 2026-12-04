variable "app_name" {
  description = "Name of the application"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}
variable "output_directory" {
  description = "Directory where the application configuration file will be created"
  type        = string
}
