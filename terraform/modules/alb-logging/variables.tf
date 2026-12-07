variable "bucket_name" {
  description = "Name of the S3 bucket used for ALB access logs"
  type        = string
}

variable "project_name" {
  description = "Name of the application or project"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string

  validation {
    condition     = contains(["development", "production"], var.environment)
    error_message = "Environment must be development or production."
  }
}

variable "log_retention_days" {
  description = "Number of days to retain ALB access logs"
  type        = number
  default     = 90

  validation {
    condition     = var.log_retention_days >= 1
    error_message = "Log retention must be at least one day."
  }
}
