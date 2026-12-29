# Azure AKS deployment

The Japan East Hani web UI is public at <https://hani-gppk4q-jp.japaneast.cloudapp.azure.com> with a Let's Encrypt TLS certificate and HTTP-to-HTTPS redirection. Only the Traefik ingress is public; the web and API Services and PostgreSQL remain private. AKS has a separate **public Entra-authenticated API endpoint** so GitHub Actions can deploy; local accounts are disabled. East Asia remains available for rollback.

The Terraform setup creates a separate resource group, VNet/subnets, private PostgreSQL Flexible Server, Basic ACR, one-node AKS cluster, and a branch-scoped GitHub OIDC identity. The AKS node pool can scale from one to two nodes. B-series SKUs are intentionally not used for a system node pool. A public load-balancer IP for HTTPS ingress adds ongoing networking charges; check Azure Cost Management for current totals.

## Cost and quota gate

The Azure account check on 2026-12-28 found an East Asia D-series vCPU quota of four and no existing AKS clusters. Southeast Asia has no eligible AKS system-node size for this subscription. The estimated always-on baseline is approximately **USD $125–$155/month** before tax, egress, additional replicas, or usage-based charges. This is a retail estimate, not a quote or a guarantee about student credits. One D2as v4 AKS node is approximately $96/month by itself; PostgreSQL B1MS compute is approximately $21/month.

The AKS pool can autoscale to two nodes, using the full four-vCPU quota. Node upgrades use one surge node; if the pool is at two nodes, that upgrade may require a temporary third node and exceed quota. Scale the pool back to one node before upgrades unless the quota has been raised.

Terraform plan and apply are separate commands. Read the plan and the current Azure for Students credit/billing page before applying. Do not apply unless the current estimate and remaining subscription credit are acceptable.

## Prepare and inspect (PowerShell)

Run commands from the Hani project root:

```powershell
az account show --query '{subscription:id,tenant:tenantId,name:name}' -o json
az ad signed-in-user show --query id -o tsv
Copy-Item infra\terraform\terraform.tfvars.example infra\terraform\terraform.tfvars
notepad infra\terraform\terraform.tfvars
```

In the copied `.tfvars`, set the IDs returned by Azure CLI and your bootstrap email. Keep `.tfvars` and Terraform state private; `.gitignore` excludes them.

Initialize and validate without creating resources:

```powershell
Set-Location infra\terraform
terraform init
terraform fmt -recursive
terraform validate
terraform plan -out hani.tfplan
terraform show hani.tfplan
```

Inspect every resource and any replacements or deletions. The plan stores generated passwords and encryption keys in local Terraform state/plan files. Keep those files on a trusted, encrypted device; never upload or commit them. Applying is a separate, explicit step and must only be done after reviewing the plan and billing.

## Regional migration

Do not change `location` in the live Terraform state to move regions: AKS and PostgreSQL are regional resources, and Terraform may replace them. The separate [Japan East compute stack](./terraform/aks-japan/) creates a new AKS cluster and VNet, peers that VNet to the existing East Asia VNet, links the existing PostgreSQL private DNS zone, and reuses the existing private database and ACR. Its address range must not overlap the current VNet. Cross-region peering adds network latency and data-transfer charges.

The Japan plan is create-only; it does not migrate or replace the existing database. Do not apply it until the exact plan, subscription quota, and cost are reviewed and approved. After approval, bootstrap the new cluster, install ingress and certificate services, deploy and test the app, and update the GitHub deployment settings and regional hostname. Keep East Asia available for rollback. Do not destroy the existing Terraform stack during cleanup because it also owns the database and registry; remove only reviewed resources after cutover approval.

## Provisioning after plan approval

Do not run `terraform apply` until the user has reviewed and approved the exact plan. If approved:

```powershell
terraform apply hani.tfplan
```

Terraform creates generated application secrets and includes them in its local state. Before the first pipeline deployment, bootstrap the app namespace once using your operator identity. From `infra\terraform`:

```powershell
Set-Location infra\terraform
$kubeconfig = Join-Path $HOME ".kube\hani-aks-config"
az aks get-credentials --resource-group (terraform output -raw resource_group_name) --name (terraform output -raw aks_cluster_name) --file $kubeconfig --overwrite-existing
kubelogin convert-kubeconfig --kubeconfig $kubeconfig -l azurecli
kubectl --kubeconfig $kubeconfig apply -f ..\kubernetes\namespace.yaml
```

The GitHub deployment identity has AKS RBAC Admin only within the existing `hani` namespace; it cannot create namespaces or administer the rest of the cluster.

Install the Helm CLI on the operator computer using the [official Helm installation guide](https://helm.sh/docs/intro/install/), then verify it with `helm version`. Install the ingress controller and certificate manager once. These cluster-level components are installed by the operator identity; GitHub Actions remains scoped to `hani`. From `infra\terraform`:

```powershell
helm repo add traefik https://traefik.github.io/charts
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm upgrade --install traefik traefik/traefik --namespace hani --kubeconfig $kubeconfig --version 43.4.0 --values ..\helm\traefik-values.yaml --wait
helm upgrade --install cert-manager jetstack/cert-manager --namespace cert-manager --create-namespace --kubeconfig $kubeconfig --version v1.22.0 --set crds.enabled=true --wait
```

The DNS label and hostname in `infra\helm\traefik-values.yaml` and the Kubernetes manifests are specific to this Azure deployment. For a new environment, choose an unused Azure DNS label and update those files together.

Add the Terraform output values to the GitHub repository as Actions secrets without displaying them in the terminal:

```powershell
terraform output -raw database_url | gh secret set HANI_DATABASE_URL --repo HanitaAbHamid/Hani_Ai_Agent
terraform output -raw jwt_secret | gh secret set HANI_JWT_SECRET --repo HanitaAbHamid/Hani_Ai_Agent
terraform output -raw credential_encryption_key | gh secret set HANI_CREDENTIAL_ENCRYPTION_KEY --repo HanitaAbHamid/Hani_Ai_Agent
terraform output -raw bootstrap_email | gh secret set HANI_BOOTSTRAP_EMAIL --repo HanitaAbHamid/Hani_Ai_Agent
terraform output -raw bootstrap_password | gh secret set HANI_BOOTSTRAP_PASSWORD --repo HanitaAbHamid/Hani_Ai_Agent
```

Optionally set `HANI_AI_PROVIDER_BASE_URL`, `HANI_AI_PROVIDER_API_KEY`, and `HANI_AI_MODEL` as GitHub Actions secrets to enable real chat. Leave all three unset to keep chat unavailable until configured.

Set the non-secret GitHub repository variables:

```powershell
gh variable set AZURE_SUBSCRIPTION_ID --repo HanitaAbHamid/Hani_Ai_Agent --body (az account show --query id -o tsv)
gh variable set AZURE_TENANT_ID --repo HanitaAbHamid/Hani_Ai_Agent --body (az account show --query tenantId -o tsv)
gh variable set AZURE_RESOURCE_GROUP --repo HanitaAbHamid/Hani_Ai_Agent --body (terraform output -raw resource_group_name)
gh variable set AZURE_AKS_NAME --repo HanitaAbHamid/Hani_Ai_Agent --body (terraform output -raw aks_cluster_name)
gh variable set AZURE_ACR_NAME --repo HanitaAbHamid/Hani_Ai_Agent --body (terraform output -raw acr_name)
gh variable set AZURE_ACR_LOGIN_SERVER --repo HanitaAbHamid/Hani_Ai_Agent --body (terraform output -raw acr_login_server)
gh variable set AZURE_CLIENT_ID --repo HanitaAbHamid/Hani_Ai_Agent --body (terraform output -raw github_actions_client_id)
```

Protect `main` with a required pull-request review before enabling automatic deployments. The workflow federates only tokens for this repository's `main` branch.

## Pipeline

`.github/workflows/ci-cd.yml` runs Python tests, frontend build and npm audit, and builds both container images on pull requests. After a successful push to `main`, it authenticates to Azure using GitHub OIDC (no client secret), pushes immutable SHA-tagged images to ACR, applies the Kubernetes manifests and runtime Secret, and waits for both rollouts.

Keep the GitHub Actions runtime secrets private. Kubernetes Secrets are base64 encoded, not encrypted application-level vaults; Azure encrypts managed disks at rest. The OIDC deployment identity has cluster-user access to authenticate and AKS RBAC Admin only within the `hani` namespace. Review/branch-protect the `main` branch and remove or rotate access if a runner or repository is compromised.

## Access the public application

Open <https://hani-gppk4q-jp.japaneast.cloudapp.azure.com>. Verify certificate status with:

```powershell
Set-Location infra\terraform
$kubeconfig = Join-Path $HOME ".kube\hani-aks-config"
az aks get-credentials --resource-group (terraform output -raw resource_group_name) --name (terraform output -raw aks_cluster_name) --file $kubeconfig --overwrite-existing
kubelogin convert-kubeconfig --kubeconfig $kubeconfig -l azurecli
kubectl --kubeconfig $kubeconfig get pods,ingress,certificates --namespace hani
```

For private troubleshooting without the public URL:

```powershell
kubectl --kubeconfig $kubeconfig port-forward --namespace hani service/web 8080:80
```

Open <http://localhost:8080>. Keep the port-forward terminal open. Stop it with `Ctrl+C`.

## Cleanup

Deleting the Terraform-managed resource group also deletes its database and application data. Back up anything needed and get explicit approval before destroying resources:

```powershell
terraform plan -destroy
terraform destroy
```

Never use `terraform destroy` merely to stop costs if you need to keep data. Stopping an AKS cluster does not stop all associated database, registry, disk, or networking charges.
