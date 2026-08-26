#!/usr/bin/env bash
set -Eeuo pipefail

service_name="feed-time.service"
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
deploy_root="${HOME}/.local/share/feed-time"
release_root="${deploy_root}/releases"
data_root="${deploy_root}/.data"
backup_root="${deploy_root}/backups"
service_unit="${HOME}/.config/systemd/user/${service_name}"
release_id="$(date -u +%Y%m%dT%H%M%SZ)-$$"
release_dir="${release_root}/${release_id}"
backup_dir="${backup_root}/${release_id}"
current_link="${deploy_root}/current"
staging_link="${deploy_root}/.current.$$"
service_was_active=false

restore_service_on_error() {
  if [[ "${service_was_active}" == true ]]; then
    systemctl --user start "${service_name}" >/dev/null 2>&1 || true
  fi
}

fail_if_service_cannot_start() {
  if ! systemctl --user is-active --quiet "${service_name}"; then
    systemctl --user status "${service_name}" --no-pager || true
    exit 1
  fi
}

trap restore_service_on_error EXIT

cd "${repo_dir}"

if [[ ! -f "${repo_dir}/package.json" ]]; then
  echo "不是有效的项目根目录：${repo_dir}" >&2
  exit 1
fi

echo "构建生产产物……"
vp run build

if [[ ! -f "${repo_dir}/.output/server/index.mjs" ]]; then
  echo "构建完成但找不到 .output/server/index.mjs" >&2
  exit 1
fi

install -d -m 0755 "${deploy_root}" "${release_root}"
install -d -m 0700 "${data_root}"
mkdir "${release_dir}"
cp -a "${repo_dir}/.output/." "${release_dir}/"

if systemctl --user is-active --quiet "${service_name}"; then
  echo "停止当前服务以切换 release 和迁移数据……"
  service_was_active=true
  systemctl --user stop "${service_name}"
fi

# The first migration copies the old database; it intentionally never removes or
# overwrites either the old checkout data or an already-created deployment DB.
if [[ ! -e "${data_root}/feed-time.sqlite" && -d "${repo_dir}/.data" ]]; then
  echo "复制现有 SQLite 数据到独立持久化目录……"
  cp -a "${repo_dir}/.data/." "${data_root}/"
fi

if [[ -e "${data_root}/feed-time.sqlite" ]]; then
  echo "备份当前 SQLite 数据……"
  install -d -m 0700 "${backup_root}"
  mkdir "${backup_dir}"
  cp -a "${data_root}/." "${backup_dir}/"
fi

if [[ -e "${current_link}" && ! -L "${current_link}" ]]; then
  echo "部署路径中的 current 不是软链接，拒绝覆盖：${current_link}" >&2
  exit 1
fi

ln -s "${release_dir}" "${staging_link}"
mv -Tf "${staging_link}" "${current_link}"

install -D -m 0644 "${repo_dir}/deploy/feed-time.service" "${service_unit}"
systemctl --user daemon-reload
systemctl --user enable --now "${service_name}"
fail_if_service_cannot_start

service_was_active=false
trap - EXIT

echo "部署完成：${release_dir}"
echo "当前 release：${current_link}"
echo "数据库目录：${data_root}"
if [[ -d "${backup_dir}" ]]; then
  echo "数据库备份：${backup_dir}"
fi
echo "服务状态：$(systemctl --user is-active "${service_name}")"
