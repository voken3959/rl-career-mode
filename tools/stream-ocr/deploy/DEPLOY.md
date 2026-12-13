# Run the OCR worker 24/7 on a free Oracle Cloud VM

This guide puts the worker on an Oracle Cloud "Always Free" machine. The machine
stays on, so the feed stays live. The cost is zero, for the life of the account.

You need:

- An Oracle Cloud account. Oracle asks for a card to check who you are. It
  charges nothing for Always Free resources.
- No name or account. `sslip.io` turns your public IP into a host name for
  free, so Caddy can make a certificate.
- About 20 minutes.

## Step 1 — Make the VM

1. Sign in to <https://cloud.oracle.com> and pick a home region near you.
2. **Compute → Instances → Create instance**.
3. Fill the form with the values below.
4. Click **Create**. The page shows the **Public IP address** when the VM is
   running. That is the address you use in `ssh ubuntu@...`.
5. Open the ports. See Step 1b below. Leave 8787 closed: only the local proxy
   uses it.

Values for the **Create instance** form:

- **Name:** anything, for example `ocr-worker`.
- **Image:** Canonical Ubuntu 24.04. Not Oracle Linux: this guide uses `apt`
  and the user `ubuntu`.
- **Shape:** Arm `VM.Standard.A1.Flex`, 1 OCPU and 6 GB. If Oracle has no Arm
  room, use `VM.Standard.E2.1.Micro` (1 GB, AMD). Both are free.
- **Primary network:** `Create new virtual cloud network` if you have none, else
  *Select existing*.
- **Subnet:** `Create new public subnet` if you have none, else *Select existing*.
- **Public IPv4 address:** `Automatically assign a public IPv4 address` = **on**.
  This box is off by default. Without it the VM cannot be reached from the
  internet, so the feed and the certificate fail.
- **Private IPv4:** leave `Automatically assign private IPv4 address` on.
- **IPv6:** leave it off.
- **CIDR block:** leave the value Oracle shows, for example `10.0.0.0/24`.
- **Names:** keep the names Oracle fills in. You can rename them later.
- **SSH keys:** *Paste public keys*, and paste the key from your computer. No
  key yet? See Step 0 below.

## Step 0 — Make a key (only if you have none)

A key is a pair of files. One stays secret on your computer. One is public and
you give it to Oracle. The key is how you log in to the VM, instead of a
password.

In Git Bash on your computer:

```sh
ssh-keygen -t ed25519
cat ~/.ssh/id_ed25519.pub
```

Press Enter at each question. Copy the whole line that starts with `ssh-ed25519`
and paste it in the **SSH keys** box. Never share the file `id_ed25519` that has
no `.pub` at the end.

When you connect later, name the private key:

```sh
ssh -i ~/.ssh/id_ed25519 ubuntu@YOUR-VM-IP
```

Oracle can also make the pair for you. Choose **Generate a key pair for me** in
the form and download both files. Then use
`ssh -i ~/Downloads/ssh-key-....key ubuntu@YOUR-VM-IP`.

### If Oracle has no Arm room

`Out of capacity for shape VM.Standard.A1.Flex` is common. You have three
options:

1. **Another availability domain.** In the form, change **Availability domain**
   from `AD-1` to `AD-2` or `AD-3` and try again.
2. **Wait and retry.** Arm room opens often. Try again in a few hours.
3. **Use the small AMD VM.** Pick `VM.Standard.E2.1.Micro` (1 GB, x86). It is
   also free and easy to get.

With the 1 GB AMD VM, give the worker room to breathe. Run these two steps.

Add swap, so a busy Chromium does not kill the machine:

```sh
sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Then install with a slower read, one every 3 seconds:

```sh
OCR_INTERVAL=3 bash deploy/install.sh
```

A read every 3 seconds still shows the score in time. `--serve` defaults to a
2 second interval.

### Step 1b — Open the ports, click by click

You are on the Networking tab. Do this:

1. **Networking → Virtual Cloud Networks**. Click **your VCN**, the one with the
   name `vcn-...`.
2. On the VCN page, find **Security Lists**. It is under the **Security** tab in
   the newer console, and under **Resources** in the older one.
3. Click **Default Security List for vcn-...**.
4. Click **Add Ingress Rules**.
5. Fill in one rule:

| Field | Value |
| --- | --- |
| Stateless | leave it off |
| Source Type | `CIDR` |
| Source CIDR | `0.0.0.0/0` |
| IP Protocol | `TCP` |
| Source Port Range | leave it empty |
| Destination Port Range | `80` |
| Description | `HTTP` |

6. Click **+ Another Ingress Rule**. Fill in the same values, with
   **Destination Port Range** `443` and Description `HTTPS`.
7. Click **Add Ingress Rules**.

Not sure which VCN? Open **Compute → Instances → your instance**. Under
**Primary VNIC** you see the subnet. Click it, then click its security list.

The VM has a second firewall. Oracle's Ubuntu image rejects everything except
port 22. `deploy/install.sh` opens 80 and 443 for you. To do it by hand:

```sh
sudo iptables -I INPUT -p tcp -m state --state NEW -m tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT -p tcp -m state --state NEW -m tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

Without this step the feed works on the VM and fails from the internet, and the
certificate cannot be made. Do not use `ufw`: it is not installed on these
images.

## Step 2 — Connect and get the code

```sh
ssh -i ~/.ssh/id_ed25519 ubuntu@YOUR-VM-IP
sudo apt-get update -y && sudo apt-get install -y git
git clone https://github.com/voken3959/rl-career-mode.git
```

## Step 3 — Install the worker

```sh
cd rl-career-mode/tools/stream-ocr
bash deploy/install.sh
```

The script installs Node 20, the worker packages, Chromium and its system
libraries, then makes a `systemd` service named `rtp-ocr`. The service starts
now and starts again after a crash or a reboot.

Check it:

```sh
curl -s http://127.0.0.1:8787/ocr-live.json | head -20
sudo journalctl -u rtp-ocr -f
```

The feed answers with `Access-Control-Allow-Origin: *`, so the site can read it.

To change the stream or the port, run the script again with `OCR_URL` or
`OCR_PORT` set:

```sh
OCR_URL=https://www.twitch.tv/rocketleague OCR_PORT=8787 bash deploy/install.sh
```

## Step 4 — Give the feed an HTTPS address

The site runs on `https:`. A browser blocks a plain `http:` feed there. Caddy is
a small web server that gets a free certificate for you.

Your name comes from your public IP. If the IP is `141.147.80.38`, the name is
`141.147.80.38.sslip.io`. Add the dots as they are. Nothing to sign up for.

1. Install Caddy:

```sh
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update -y
sudo apt-get install -y caddy
```

2. Point Caddy at the feed. Change the host name to your own:

```sh
sudo tee /etc/caddy/Caddyfile >/dev/null <<'EOF'
141.147.80.38.sslip.io {
  reverse_proxy 127.0.0.1:8787
}
EOF
sudo systemctl reload caddy
```

3. Wait about 20 seconds for the certificate, then test from your own computer:

```sh
curl -s https://YOUR-VM-IP.sslip.io/ocr-live.json | head -20
```

A working feed answers `200` and sends `Access-Control-Allow-Origin: *`.

If the certificate fails, check that TCP 80 and 443 are open in the Oracle
Security List and in the VM `iptables`.

Want a nicer name, such as `rlocr.duckdns.org`? Make it at
<https://www.duckdns.org>, point it at the IP, and put that name in the Caddyfile
instead. The steps are the same.

## Step 5 — Point the site at the feed

Open this once and press **Use feed**:

```text
https://rl-career-mode.vercel.app/ocr?feed=https://YOUR-VM-IP.sslip.io/ocr-live.json
```

The page keeps the address in the browser. The live strip on the tournaments
page reads the same address.

## Keep it running

- Oracle can take back an Always Free VM that sits idle for 7 days. A worker
  that reads a stream is never idle, so this rarely happens. Log in to the
  console now and then to be safe.
- Update the code with:

```sh
cd ~/rl-career-mode && git pull && cd tools/stream-ocr && npm install
sudo systemctl restart rtp-ocr
```

- The worker does not log in to Twitch and does not download video. Twitch and
  YouTube have their own rules for automated capture. Check them before you
  make the feed public.

## If something fails

| Problem | Check |
| --- | --- |
| Service restarts again and again | `sudo journalctl -u rtp-ocr -n 50`. A missing Chromium library shows as `error while loading shared libraries`. |
| Feed URL gives 502 | Is the worker up? `systemctl status rtp-ocr`. |
| Site shows "The feed did not load" | The browser blocked mixed content, or CORS failed. Use `https:` and the worker's own server. |
| Certificate error | Port 80 is closed, or the name does not match your IP. |
| Feed works, then stops after a reboot | The `iptables` rules were not saved. Run `sudo netfilter-persistent save`. |
| Works on the VM, not from outside | Two firewalls exist. Open 80 and 443 in the Oracle Security List **and** with the `iptables` commands above. |
| `ssh` says no route or times out | The VM has no public IP. See below. |

### Give the VM a public IP after it exists

1. **Compute → Instances → your instance**.
2. Click the **Networking** tab (next to **Details**). The **Attached VNICs**
   section is on that tab. Click the VNIC name, for example `ocr-worker`.
3. Under **Resources**, click **IP administration** (older console: **IP Addresses**).
4. On the primary private IP row, click the **Actions** menu (three dots) and
   select **Edit**.
5. Under **Public IP type**, select **Ephemeral public IP**.
6. Click **Update**.

The VNIC page now shows a **Public IP address**. An ephemeral address is free and
lives with the instance. It does not change while the instance runs.
