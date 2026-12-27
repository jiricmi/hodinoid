#!/usr/bin/env bash
# PROTOTYPE. Run a command in its own network namespace and list every host it contacts
# (DNS queries + TLS SNI). Usage: ./capture.sh <label> <command...>
set -u
mkdir -p captures
label=$1; shift
pcap=$PWD/captures/$label.pcap
rm -f "$pcap"
pasta --config-net --pcap "$pcap" -- "$@"
code=$?
{
  echo "# $label (exit $code): $*"
  echo "## DNS"; tshark -r "$pcap" -Y 'dns.flags.response == 0' -T fields -e dns.qry.name 2>/dev/null | sort | uniq -c
  echo "## TLS SNI"; tshark -r "$pcap" -Y 'tls.handshake.extensions_server_name' -T fields -e tls.handshake.extensions_server_name 2>/dev/null | sort | uniq -c
} | tee "captures/$label.txt"
