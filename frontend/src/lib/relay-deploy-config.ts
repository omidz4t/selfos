export type RelayWwwFolder = 'default' | 'disabled'

/** Default chatmail.ini values — shown as placeholders on the deploy form. */
export const RELAY_INI_DEFAULTS = {
  max_user_send_per_minute: '60',
  max_user_send_burst_size: '10',
  max_mailbox_size: '500M',
  max_message_size: '31457280',
  delete_mails_after: '20',
  delete_large_after: '7',
  delete_inactive_users_after: '90',
  username_min_length: '9',
  username_max_length: '9',
  password_min_length: '9',
  mtail_address: '127.0.0.1',
} as const

export type RelayDeployConfig = {
  self_signed_tls: boolean
  disable_ipv6: boolean
  www_folder: RelayWwwFolder
  privacy_mail: string
  privacy_postal: string
  privacy_pdo: string
  privacy_supervisor: string
  iroh_relay: string
  max_user_send_per_minute: string
  max_user_send_burst_size: string
  max_mailbox_size: string
  max_message_size: string
  delete_mails_after: string
  delete_large_after: string
  delete_inactive_users_after: string
  username_min_length: string
  username_max_length: string
  password_min_length: string
  mtail_address: string
  imap_rawlog: boolean
  imap_compress: boolean
}

export const defaultRelayDeployConfig = (): RelayDeployConfig => ({
  self_signed_tls: false,
  disable_ipv6: false,
  www_folder: 'default',
  privacy_mail: '',
  privacy_postal: '',
  privacy_pdo: '',
  privacy_supervisor: '',
  iroh_relay: '',
  max_user_send_per_minute: '',
  max_user_send_burst_size: '',
  max_mailbox_size: '',
  max_message_size: '',
  delete_mails_after: '',
  delete_large_after: '',
  delete_inactive_users_after: '',
  username_min_length: '',
  username_max_length: '',
  password_min_length: '',
  mtail_address: '',
  imap_rawlog: false,
  imap_compress: false,
})

/** `_chat.example.org` when self-signed TLS is enabled for `chat.example.org`. */
export function relaySelfSignedDomain(appDomain: string): string {
  const trimmed = appDomain.trim()
  if (!trimmed || trimmed.startsWith('_')) {
    return trimmed
  }
  const dot = trimmed.indexOf('.')
  if (dot === -1) {
    return `_${trimmed}`
  }
  return `_${trimmed.slice(0, dot)}${trimmed.slice(dot)}`
}

export function relayEffectiveMailDomain(
  appDomain: string,
  selfSignedTls: boolean,
): string {
  return selfSignedTls ? relaySelfSignedDomain(appDomain) : appDomain.trim()
}

export function relayHasAdvancedConfig(config: RelayDeployConfig): boolean {
  return (
    config.privacy_pdo.trim().length > 0 ||
    config.privacy_supervisor.trim().length > 0 ||
    config.max_user_send_per_minute.trim().length > 0 ||
    config.max_user_send_burst_size.trim().length > 0 ||
    config.max_mailbox_size.trim().length > 0 ||
    config.max_message_size.trim().length > 0 ||
    config.delete_mails_after.trim().length > 0 ||
    config.delete_large_after.trim().length > 0 ||
    config.delete_inactive_users_after.trim().length > 0 ||
    config.username_min_length.trim().length > 0 ||
    config.username_max_length.trim().length > 0 ||
    config.password_min_length.trim().length > 0 ||
    config.mtail_address.trim().length > 0 ||
    config.imap_rawlog ||
    config.imap_compress
  )
}

export function relayConfigReviewLabel(config: RelayDeployConfig): string {
  const parts: string[] = []
  if (config.self_signed_tls) {
    parts.push('self-signed TLS')
  }
  if (config.disable_ipv6) {
    parts.push('IPv6 off')
  }
  if (config.www_folder === 'disabled') {
    parts.push('no web pages')
  }
  if (config.iroh_relay.trim()) {
    parts.push(`iroh ${config.iroh_relay.trim()}`)
  }
  if (config.mtail_address.trim()) {
    parts.push(`mtail ${config.mtail_address.trim()}`)
  }
  if (config.privacy_mail.trim()) {
    parts.push(`privacy ${config.privacy_mail.trim()}`)
  }
  if (config.imap_rawlog) {
    parts.push('imap rawlog')
  }
  if (config.imap_compress) {
    parts.push('imap compress')
  }
  return parts.length > 0 ? parts.join(' · ') : 'chatmail defaults'
}