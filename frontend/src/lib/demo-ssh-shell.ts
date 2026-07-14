/**
 * Minimal interactive fake shell for demo mode SSH (no live PTY / WebSocket).
 */

export type DemoShellMeta = {
  host: string
  username: string
  label?: string
}

const HELP = `SelfOS demo shell — no live server.
Commands: help, clear, uname, hostname, whoami, pwd, ls, id, df, free, cat, date, env, exit
`

function prompt(meta: DemoShellMeta): string {
  const host = meta.host || 'selfos-demo'
  const short = host.includes('.') ? host.split('.')[0]! : host
  return `\x1b[1;32m${meta.username}@${short}\x1b[0m:\x1b[1;34m~\x1b[0m# `
}

export function demoShellBanner(meta: DemoShellMeta): string {
  const host = meta.host || 'selfos-demo'
  return (
    `\x1b[36mSelfOS demo SSH\x1b[0m — simulated session to ${meta.username}@${host}\r\n` +
    `Type \x1b[1mhelp\x1b[0m for commands. This is not a real remote shell.\r\n\r\n` +
    prompt(meta)
  )
}

export function demoShellPrompt(meta: DemoShellMeta): string {
  return prompt(meta)
}

/** Run one command line (no trailing newline). Returns PTY output including next prompt unless exit. */
export function runDemoShellCommand(
  line: string,
  meta: DemoShellMeta,
): { output: string; exit?: boolean } {
  const trimmed = line.trim()
  const [cmd, ...args] = trimmed.split(/\s+/)
  const host = meta.host || 'selfos-demo'
  const short = host.includes('.') ? host.split('.')[0]! : host

  if (!cmd) {
    return { output: prompt(meta) }
  }

  switch (cmd) {
    case 'help':
    case '?':
      return { output: HELP + prompt(meta) }
    case 'clear':
      return { output: '\x1b[2J\x1b[H' + prompt(meta) }
    case 'exit':
    case 'logout':
      return {
        output: 'logout\r\nConnection to demo closed.\r\n',
        exit: true,
      }
    case 'uname':
      if (args[0] === '-a') {
        return {
          output: `Linux ${short} 6.8.0-demo #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux\r\n${prompt(meta)}`,
        }
      }
      return { output: `Linux\r\n${prompt(meta)}` }
    case 'hostname':
      return { output: `${short}\r\n${prompt(meta)}` }
    case 'whoami':
      return { output: `${meta.username}\r\n${prompt(meta)}` }
    case 'pwd':
      return { output: `/root\r\n${prompt(meta)}` }
    case 'id':
      return {
        output: `uid=0(${meta.username}) gid=0(${meta.username}) groups=0(${meta.username})\r\n${prompt(meta)}`,
      }
    case 'date':
      return {
        output: `${new Date().toUTCString()}\r\n${prompt(meta)}`,
      }
    case 'ls':
      return {
        output:
          'bin  boot  dev  etc  home  lib  media  mnt  opt  proc  root  run  sbin  srv  sys  tmp  usr  var\r\n' +
          prompt(meta),
      }
    case 'df':
      return {
        output:
          'Filesystem     1K-blocks    Used Available Use% Mounted on\r\n' +
          '/dev/sda1       82441728 31457280  46796800  41% /\r\n' +
          'tmpfs            4048576        0   4048576   0% /dev/shm\r\n' +
          prompt(meta),
      }
    case 'free':
      return {
        output:
          '               total        used        free      shared  buff/cache   available\r\n' +
          'Mem:         8097152     1245184     5120000       32768     1731968     6584320\r\n' +
          'Swap:              0           0           0\r\n' +
          prompt(meta),
      }
    case 'env':
    case 'printenv':
      return {
        output:
          `USER=${meta.username}\r\nHOME=/root\r\nSHELL=/bin/bash\r\n` +
          `HOSTNAME=${short}\r\nSELFOS_DEMO=1\r\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\r\n` +
          prompt(meta),
      }
    case 'cat': {
      const file = args[0] ?? ''
      if (file === '/etc/os-release' || file === 'os-release') {
        return {
          output:
            'PRETTY_NAME="Debian GNU/Linux 12 (bookworm) [SelfOS demo]"\r\n' +
            'NAME="Debian GNU/Linux"\r\nVERSION_ID="12"\r\nID=debian\r\n' +
            prompt(meta),
        }
      }
      if (file === '/etc/hostname') {
        return { output: `${short}\r\n${prompt(meta)}` }
      }
      if (!file) {
        return {
          output: `cat: missing file operand\r\n${prompt(meta)}`,
        }
      }
      return {
        output: `cat: ${file}: No such file or directory\r\n${prompt(meta)}`,
      }
    }
    case 'echo':
      return {
        output: `${args.join(' ')}\r\n${prompt(meta)}`,
      }
    default:
      return {
        output: `bash: ${cmd}: command not found\r\n${prompt(meta)}`,
      }
  }
}
