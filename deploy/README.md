# Azure VM Deployment

This branch contains the production deployment files for running AGROSI on one Azure Ubuntu VM with Docker Compose.

## VM setup

Install Docker on the VM:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```

Log out and back in after adding the user to the `docker` group.

## Production env

Create the app directory and copy `.env.production.example` to `.env.production` on the VM:

```bash
mkdir -p ~/agrosi
cd ~/agrosi
cp .env.production.example .env.production
nano .env.production
```

Do not commit `.env.production`.

For IP-only testing, keep:

```text
SITE_ADDRESS=:80
```

For a real domain after DNS points to the VM, use:

```text
SITE_ADDRESS=api.example.com
```

## Manual deploy

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production exec backend python -m scripts.seed_content
docker compose -f docker-compose.prod.yml --env-file .env.production ps
```

Health check:

```bash
curl http://localhost/health
```

## Stop for one-day testing

Stop containers but keep data:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production down
```

Stop Azure compute billing:

```bash
az vm deallocate --resource-group <resource-group-name> --name <vm-name>
```

Delete everything when finished:

```bash
az group delete --name <resource-group-name>
```
