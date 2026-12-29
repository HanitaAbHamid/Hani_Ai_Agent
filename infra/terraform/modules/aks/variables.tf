variable "name" { type = string }
variable "location" { type = string }
variable "resource_group_name" { type = string }
variable "subnet_id" { type = string }
variable "tenant_id" { type = string }
variable "vm_size" { type = string }
variable "zones" {
  type    = list(string)
  default = null
}
variable "tags" { type = map(string) }
