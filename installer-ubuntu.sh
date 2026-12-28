#!/usr/bin/env bash
# Installs the Vaevia team server on Ubuntu (22.04 or later), with Docker Compose, from the root of this repository.
# Guide: docs/acces-distant.en.md (HTTPS) and serveur/README.en.md (Docker Compose).
#
#   ./installer-ubuntu.sh                          installs or brings up to date (asks questions if needed)
#   ./installer-ubuntu.sh --yes                    no questions: default answers
#   ./installer-ubuntu.sh --update                 git pull, then rebuilds and restarts
#   ./installer-ubuntu.sh --status | --stop | --reconnect | --help
#
# Modes (--mode):
#   http      (default) the team opens http://<IP of this server>:8080, nothing to install on their PCs. Everything
#             travels in clear text on the network, and the Wiki shares the admin address: trusted network only.
#   internal  HTTPS with Caddy's internal authority: two names (internal DNS or hosts file), a root certificate to
#             install on each PC.
#   internet  HTTPS with Let's Encrypt: two real domain names, ports 80 and 443 reachable from the Internet.
# Developers install nothing by hand: their agent gets the CLI from the server (<address>/vaevia).
# Run again, it only redoes what is missing: the data stays in the Docker volumes.
# Internet is needed during the installation (apt packages, node and caddy Docker images); afterwards nothing goes out.
# Network without Internet: docs/hors-ligne.en.md.
# French option names (--oui, --mettre-a-jour, --etat, --arreter, --reconnecter, --domaine, --sans-paquets) still work.
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RACINE"
PROJET=vaevia

MODE=""; DOMAINE=""; DOMAINE_PAGES=""; PORT=""; OUI=0; ACTION=installer; SANS_PAQUETS=0
aide() { sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; cat <<'EOF'

Options:
  --mode http|internal|internet    (default: http, or the one of the existing installation)
  --domain <name>                  HTTPS: admin name (default: vaevia.lan)
  --pages-domain <name>            HTTPS: Wiki name, other than --domain (default: vaevia-pages.lan)
  --port <n>                       server port (default: 8080; open to the network in http mode, local behind Caddy)
  --yes                            no questions
  --no-packages                    do not install Docker or Git with apt (already installed another way)
Exit codes: 0 success, 1 failure, 2 usage.
EOF
}
usage() { echo "installer-ubuntu.sh: $*" >&2; echo "see: ./installer-ubuntu.sh --help" >&2; exit 2; }
while [ $# -gt 0 ]; do
	case "$1" in
		--mode) [ $# -ge 2 ] || usage "--mode needs a value"; MODE="$2"; shift 2 ;;
		--domain|--domaine) [ $# -ge 2 ] || usage "$1 needs a value"; DOMAINE="$2"; shift 2 ;;
		--pages-domain|--domaine-pages) [ $# -ge 2 ] || usage "$1 needs a value"; DOMAINE_PAGES="$2"; shift 2 ;;
		--port) [ $# -ge 2 ] || usage "--port needs a value"; PORT="$2"; shift 2 ;;
		--yes|--oui) OUI=1; shift ;;
		--no-packages|--sans-paquets) SANS_PAQUETS=1; shift ;;
		--update|--mettre-a-jour) ACTION=maj; shift ;;
		--status|--etat) ACTION=etat; shift ;;
		--stop|--arreter) ACTION=arreter; shift ;;
		--reconnect|--reconnecter) ACTION=reconnecter; shift ;;
		-h|--help|--aide) aide; exit 0 ;;
		*) usage "unknown option: $1" ;;
	esac
done
if [ -n "$PORT" ]; then
	[[ "$PORT" =~ ^[0-9]+$ ]] && [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || usage "--port: a number from 1 to 65535"
fi
# « internal » s'écrit « interne » dans .env (valeur des installations d'avant le 30/11/2026).
[ "$MODE" = internal ] && MODE=interne
case "$MODE" in ""|interne|internet|http) ;; *) usage "--mode: internal, internet or http (got « $MODE »)" ;; esac
NOM_OK='^[A-Za-z0-9]([A-Za-z0-9-]{0,62}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,62}[A-Za-z0-9])?)+$'

etape() { printf '\n== %s\n' "$*"; }
info() { printf '   %s\n' "$*"; }
echec() { printf '\nFAILED: %s\n' "$*" >&2; exit 1; }
SUDO=""; [ "$(id -u)" -eq 0 ] || SUDO="sudo"

# --- .env : lire et poser une clé sans toucher au reste du fichier ---
lire_env() { [ -f .env ] && sed -n "s/^$1=//p" .env | tail -1 || true; }
poser_env() {
	local cle="$1" val="$2"
	if grep -q "^$cle=" .env; then
		local tmp; tmp="$(mktemp)"
		awk -v c="$cle" -v v="$val" 'BEGIN { FS = OFS = "=" } $1 == c { print c "=" v; next } { print }' .env > "$tmp"
		cat "$tmp" > .env; rm -f "$tmp"
	else
		printf '%s=%s\n' "$cle" "$val" >> .env
	fi
}

# --- Docker : « docker » si l'utilisateur y a droit, sinon « sudo docker » (groupe docker pas encore actif) ---
DOCKER=(docker)
choisir_docker() {
	if docker info >/dev/null 2>&1; then DOCKER=(docker)
	elif [ -n "$SUDO" ] && $SUDO docker info >/dev/null 2>&1; then DOCKER=($SUDO docker)
	else echec "Docker does not answer (sudo systemctl start docker; log: sudo journalctl -u docker)"; fi
}
dc() { "${DOCKER[@]}" compose "$@"; }
# Commande dans un conteneur : entrée fermée (sinon « exec -T » peut attendre le terminal sans fin, vu sous sudo sur
# Ubuntu, 30/11/2026), et 60 s au plus.
dce() { timeout 60 "${DOCKER[@]}" compose exec -T "$@" </dev/null; }
# Lien du compte admin, lu dans le conteneur ; code 0 même sans fichier (vide alors), autre code si la lecture échoue.
lire_lien() { dce wdd sh -c 'cat /donnees/lien-admin.txt 2>/dev/null; true' 2>/dev/null; }
LIEN_SECOURS="sudo cat /var/lib/docker/volumes/${PROJET}_wdd-donnees/_data/lien-admin.txt"

paquets() {
	etape "Packages: Docker, Compose, Git"
	local manque=()
	command -v git >/dev/null 2>&1 || manque+=(git)
	command -v docker >/dev/null 2>&1 || manque+=(docker.io)
	if ! docker compose version >/dev/null 2>&1 && ! $SUDO docker compose version >/dev/null 2>&1; then manque+=(docker-compose-v2); fi
	if [ ${#manque[@]} -eq 0 ]; then info "already there: $(docker --version 2>/dev/null || $SUDO docker --version)"; return; fi
	[ "$SANS_PAQUETS" -eq 0 ] || echec "missing: ${manque[*]} (--no-packages: install them yourself)"
	command -v apt-get >/dev/null 2>&1 || echec "apt-get not found: this script targets Ubuntu; elsewhere, install ${manque[*]} then run again with --no-packages"
	info "installing: ${manque[*]}"
	local journal; journal="$(mktemp -t vaevia-apt.XXXXXX)"
	info "(details in $journal)"
	{ $SUDO apt-get update && $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y "${manque[@]}"; } > "$journal" 2>&1 \
		|| echec "apt could not install ${manque[*]} (log: $journal). On an old Ubuntu, follow https://docs.docker.com/engine/install/ubuntu/ then run again"
	if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
		$SUDO systemctl enable --now docker >/dev/null 2>&1 || true   # redémarre avec la machine (et le serveur avec lui)
	fi
	if [ -n "$SUDO" ] && ! id -nG | grep -qw docker; then
		$SUDO usermod -aG docker "$(id -un)" && info "$(id -un) added to the docker group (active at the next login; until then the script uses sudo)"
	fi
}

demander() {   # demander <question> <défaut> : la réponse, ou le défaut avec --yes ou sans terminal
	local r=""
	if [ "$OUI" -eq 0 ] && [ -t 0 ]; then read -r -p "   $1 [$2]: " r || true; fi
	printf '%s' "${r:-$2}"
}

# Mode http : l'adresse écrite dans .env (WDD_URL) est une IP que cette machine n'a plus (DHCP, autre réseau) : elle est
# remplacée par l'IP actuelle. Un nom (DNS) n'est jamais changé. Question posée au terminal : derrière une redirection de
# ports, l'IP publique n'est pas une IP de la machine, et la réponse permet de la garder.
adresse_http() {
	[ "$(lire_env VAEVIA_MODE)" = http ] || return 0
	local url hote port ips ip nouvelle
	url="$(lire_env WDD_URL)"
	[[ "$url" =~ ^http://([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+):([0-9]+)$ ]] || return 0
	hote="${BASH_REMATCH[1]}"; port="${BASH_REMATCH[2]}"
	ips=" $(hostname -I 2>/dev/null || true) "
	case "$hote" in 127.*) return 0 ;; esac
	case "$ips" in *" $hote "*) return 0 ;; esac
	ip="$(printf '%s' "$ips" | awk '{print $1}')"; [ -n "$ip" ] || return 0
	info "$hote is no longer an address of this machine (now: $ip)."
	nouvelle="$(demander "Address the team opens" "http://$ip:$port")"
	[[ "$nouvelle" =~ ^http://[A-Za-z0-9.-]+:[0-9]+$ ]] || { info "invalid address « $nouvelle »: $url kept"; return 0; }
	[ "$nouvelle" = "$url" ] && return 0
	poser_env WDD_URL "$nouvelle"
	info "address changed: $url -> $nouvelle"
	info "In each connected repo: put $nouvelle in .outil.json (\"serveur\"), then vaevia connect. Old links and bookmarks: replace the address."
}

reglages() {
	etape "Settings (.env)"
	if [ ! -f .env ]; then cp .env.exemple .env; info ".env created from .env.exemple"; else info "existing .env kept (only the keys below change)"; fi
	local ancien_mode; ancien_mode="$(lire_env VAEVIA_MODE)"
	# Port : --port, sinon celui de l'installation déjà faite (WDD_PORT_PUBLIE, « 127.0.0.1:8080 » ou « 8080 »), sinon 8080.
	local ancien_port; ancien_port="$(lire_env WDD_PORT_PUBLIE)"; ancien_port="${ancien_port##*:}"
	[[ "$ancien_port" =~ ^[0-9]+$ ]] || ancien_port=""
	PORT="${PORT:-${ancien_port:-8080}}"
	MODE="${MODE:-${ancien_mode:-http}}"
	case "$MODE" in interne|internet|http) ;; *) usage "--mode: internal, internet or http (got « $MODE »)" ;; esac
	poser_env COMPOSE_PROJECT_NAME "$PROJET"
	poser_env VAEVIA_MODE "$MODE"
	if [ "$MODE" = http ]; then
		local ip; ip="$(hostname -I 2>/dev/null | awk '{print $1}')"; ip="${ip:-127.0.0.1}"
		poser_env COMPOSE_FILE docker-compose.yml
		poser_env WDD_PORT_PUBLIE "$PORT"
		# Adresse déjà réglée (à la main, par ex. un nom du DNS interne) et du même port : gardée.
		local url; url="$(lire_env WDD_URL)"
		[[ "$url" =~ ^http://[A-Za-z0-9.-]+:$PORT$ ]] || url="http://$ip:$PORT"
		poser_env WDD_URL "$url"
		poser_env WDD_URL_PAGES ""; poser_env WDD_HTTPS ""; poser_env WDD_DOMAINE ""; poser_env WDD_DOMAINE_PAGES ""
		adresse_http; url="$(lire_env WDD_URL)"
		info "http mode: $url, in clear text on the network (invitation links and cookies readable)."
		info "Docker opens this port itself, before ufw: Ubuntu's firewall does not protect it."
		return
	fi
	local d dp
	d="${DOMAINE:-$(lire_env WDD_DOMAINE)}"; dp="${DOMAINE_PAGES:-$(lire_env WDD_DOMAINE_PAGES)}"
	[ -n "$d" ] || d="$(demander "Admin name" vaevia.lan)"
	[ -n "$dp" ] || dp="$(demander "Wiki name (other than the first one)" vaevia-pages.lan)"
	[[ "$d" =~ $NOM_OK ]] || usage "invalid admin name: « $d » (e.g. vaevia.lan)"
	[[ "$dp" =~ $NOM_OK ]] || usage "invalid Wiki name: « $dp » (e.g. vaevia-pages.lan)"
	[ "${d,,}" != "${dp,,}" ] || usage "the two names must differ (Wiki isolation: docs/acces-distant.en.md)"
	DOMAINE="$d"; DOMAINE_PAGES="$dp"
	poser_env COMPOSE_FILE "docker-compose.yml:docker-compose.https.yml"
	poser_env WDD_DOMAINE "$d"
	poser_env WDD_DOMAINE_PAGES "$dp"
	poser_env WDD_CADDYFILE "$([ "$MODE" = interne ] && echo Caddyfile.interne || echo Caddyfile)"
	# Le serveur reste derrière Caddy : joignable par Caddy et par cette machine seulement.
	poser_env WDD_PORT_PUBLIE "127.0.0.1:$PORT"
	# Posés par docker-compose.https.yml à partir des deux noms : vides ici.
	poser_env WDD_URL ""; poser_env WDD_URL_PAGES ""; poser_env WDD_HTTPS ""
	info "admin: https://$d   Wikis: https://$dp   ($([ "$MODE" = interne ] && echo internal || echo "$MODE"))"
	case "${dp,,}" in *".${d,,}") info "warning: $dp is a subdomain of $d; another domain is better (serveur/README.en.md, “Page isolation”)." ;; esac
}

attendre_sante() {
	etape "Starting (the first start builds the image: a few minutes)"
	dc up -d --build --remove-orphans
	local id etat="" i
	id="$(dc ps -q wdd)"; [ -n "$id" ] || echec "server container missing (log: docker compose logs wdd)"
	for i in $(seq 1 60); do
		etat="$("${DOCKER[@]}" inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || true)"
		[ "$etat" = healthy ] && break
		[ "$etat" = unhealthy ] && break
		sleep 3
	done
	[ "$etat" = healthy ] || echec "server not ready (state: ${etat:-unknown}); log: docker compose logs wdd"
	info "server ready (healthy)"
}

racine_caddy() {
	[ "$(lire_env VAEVIA_MODE)" = interne ] || return 0
	local i
	for i in $(seq 1 20); do
		if dce caddy cat /data/caddy/pki/authorities/local/root.crt > racine-caddy.crt.tmp 2>/dev/null && [ -s racine-caddy.crt.tmp ]; then
			mv racine-caddy.crt.tmp racine-caddy.crt; return 0
		fi
		sleep 2
	done
	rm -f racine-caddy.crt.tmp
	echec "Caddy root certificate not found (log: docker compose logs caddy)"
}

lien_admin() {
	local l
	if ! l="$(lire_lien)"; then
		info "admin account link unreadable in the container; read it on disk: $LIEN_SECOURS"
	elif [ -n "$l" ]; then
		echo; echo "   Admin account link (open it yourself, never pass it on; it works only once):"
		echo "   $l"
	else
		info "admin account already created (link lost: ./installer-ubuntu.sh --reconnect)"
	fi
}

resume() {
	local mode d dp ip url
	mode="$(lire_env VAEVIA_MODE)"; d="$(lire_env WDD_DOMAINE)"; dp="$(lire_env WDD_DOMAINE_PAGES)"
	ip="$(hostname -I 2>/dev/null | awk '{print $1}')"; ip="${ip:-<IP of this server>}"
	if [ "$mode" = http ]; then url="$(lire_env WDD_URL)"; else url="https://$d"; fi
	etape "Installed"
	lien_admin
	echo
	echo "   The team opens: $url"
	if [ "$mode" = http ]; then
		cat <<EOF
     Nothing to install on the PCs. Any other address of this machine (new IP, DNS name) also works to sign in; each
     address has its own session. Everything travels in clear text: trusted network only.
     If the IP changes: open the new one, and run ./installer-ubuntu.sh again to write it in .env. The connected repos
     keep the old one (.outil.json): a fixed IP, a DHCP reservation or a DNS name avoids that.
EOF
	else
		cat <<EOF
     On each PC, both names must lead to this server ($ip): internal DNS, or else a line in the hosts file
     (Windows: C:\\Windows\\System32\\drivers\\etc\\hosts, as administrator; Linux, macOS: /etc/hosts):
        $ip  $d $dp
EOF
		if [ "$mode" = interne ]; then
			cat <<EOF
     And trust the internal authority: copy $RACINE/racine-caddy.crt to the PC (it is not secret), then
      - browsers (Windows): certutil -user -addstore Root racine-caddy.crt   (Firefox: its own settings)
      - vaevia CLI and agents: setx NODE_EXTRA_CA_CERTS C:\\Tools\\racine-caddy.crt   then reopen the terminal
                               (Linux, macOS: export NODE_EXTRA_CA_CERTS=~/racine-caddy.crt in the shell profile)
EOF
		fi
	fi
	cat <<EOF

   Developers: create the project in the web interface; its screen gives the sentence to say to the agent, e.g.:
     Connect this repo to the feedback server $url (project <P>) with the vaevia CLI: run vaevia method and follow § 0 (if vaevia is missing: $url/vaevia).
   The agent installs the CLI itself from $url/vaevia: only Node 24 or later and Git are needed on the PC.

   Next: Administration → Backup, to turn on. Docker opens the server ports itself, before ufw.
   Commands: ./installer-ubuntu.sh --status | --update | --stop | --reconnect
EOF
}

case "$ACTION" in
	installer)
		echo "Vaevia: installing the team server ($RACINE)"
		[ -f docker-compose.yml ] && [ -f .env.exemple ] || echec "run it from the Vaevia repository (docker-compose.yml not found)"
		paquets; choisir_docker; reglages; attendre_sante; racine_caddy; resume ;;
	maj)
		choisir_docker
		[ -f .env ] || echec "not installed yet: ./installer-ubuntu.sh"
		etape "Updating the repository"
		git pull --ff-only || echec "git pull failed (local changes? git status)"
		adresse_http
		attendre_sante; racine_caddy; info "up to date: $(cat VERSION 2>/dev/null || echo '?')" ;;
	etat)
		choisir_docker; dc ps ;;
	arreter)
		choisir_docker; dc stop; info "stopped (the data stays; start again: ./installer-ubuntu.sh)" ;;
	reconnecter)
		choisir_docker
		if l="$(dce wdd node serveur/src/lien.ts --donnees /donnees reconnexion --admin 2>/dev/null)" && [ -n "$l" ]; then
			echo "Admin reconnection link (7 days, once; never pass it on):"; echo "$l"
		elif l="$(lire_lien)" && [ -n "$l" ]; then
			# Aucun admin encore : le lien de création du premier démarrage n'a pas servi.
			echo "Admin account not created yet; creation link (once, never pass it on):"; echo "$l"
		else
			echec "no link (server stopped? ./installer-ubuntu.sh --status; log: docker compose logs wdd; file: $LIEN_SECOURS)"
		fi ;;
esac
