app_name    = "autonomous-infrastructure-platform"
environment = "production"
vpc_cidr    = "10.1.0.0/16"

availability_zones = ["use1-az1", "use1-az2"]

public_subnet_cidrs = [
  "10.1.1.0/24",
  "10.1.2.0/24"
]

private_subnet_cidrs = [
  "10.1.11.0/24",
  "10.1.12.0/24"
]
