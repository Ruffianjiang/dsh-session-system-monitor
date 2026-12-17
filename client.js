window.__ModuleLoader__.load({
  id: 'dsh-session-system-monitor',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'system-monitor'
    const SNAPSHOT_ROUTE = 'system-monitor/snapshot'
    const POLL_MS = 2000
    const FETCH_TIMEOUT_MS = 8000

    const zh = {
      title: '系统监控',
      groupAria: '系统监控，每 {seconds} 秒自动刷新',
      loading: '正在读取系统数据…',
      error: '暂时无法读取系统数据，正在重试…',
      stale: '数据未更新，正在重试',
      cpu: 'CPU',
      memory: '内存',
      disk: '磁盘',
      diskNamed: '磁盘 {id}',
      gpu: 'GPU',
      gpuIndexed: 'GPU {index}',
      network: '网络',
      sampling: '采样中…',
      unavailable: '不可用',
      gpuLoading: '正在检测 GPU…',
      gpuReadFailed: '实时 GPU 读数暂时不可用',
      gpuNoUsage: '无实时使用率',
      cpuUnknown: '未知处理器',
      coresDetail: '{cores} 个逻辑核心',
      memoryDetail: '已用 {used}，共 {total}',
      diskDetail: '已用 {used}，共 {total}',
      noDisk: '未检测到磁盘',
      vram: '显存 {used} / {total}',
      noGpu: '未检测到 GPU',
      networkValue: '↓ {down} ↑ {up}',
      networkSubtitle: '所有网络接口合计',
      networkErrorDetail: '暂时无法读取网络速率',
      networkUnavailableDetail: '当前平台暂不支持网络速率采样',
      refreshNote: '实时 · 每 {seconds} 秒刷新',
    }

    const en = {
      title: 'System monitor',
      groupAria: 'System monitor, updates every {seconds} seconds',
      loading: 'Reading system stats…',
      error: 'System stats are temporarily unavailable. Retrying…',
      stale: 'Not updated. Retrying…',
      cpu: 'CPU',
      memory: 'Memory',
      disk: 'Disk',
      diskNamed: 'Disk {id}',
      gpu: 'GPU',
      gpuIndexed: 'GPU {index}',
      network: 'Network',
      sampling: 'Sampling…',
      unavailable: 'Unavailable',
      gpuLoading: 'Checking GPU…',
      gpuReadFailed: 'Live GPU readings are temporarily unavailable',
      gpuNoUsage: 'real-time usage unavailable',
      cpuUnknown: 'Unknown processor',
      coresDetail: '{cores} logical cores',
      memoryDetail: '{used} used of {total}',
      diskDetail: '{used} used of {total}',
      noDisk: 'No disk detected',
      vram: 'VRAM {used} of {total}',
      noGpu: 'No GPU detected',
      networkValue: '↓ {down} ↑ {up}',
      networkSubtitle: 'All network interfaces combined',
      networkErrorDetail: 'Network speed is temporarily unavailable',
      networkUnavailableDetail: 'Network speed is not available on this platform',
      refreshNote: 'Live · updates every {seconds} seconds',
    }

    const STYLE = `
.dsh-sysmon {
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
  min-width: 0;
  padding: 4px 6px 2px;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.dsh-sysmon--notice {
  gap: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmon__metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dsh-sysmon__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}
.dsh-sysmon__label {
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sysmon__value {
  flex: none;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  white-space: nowrap;
}
.dsh-sysmon__value--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__value--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__bar {
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-brand-primary);
  transition: width 280ms ease;
}
.dsh-sysmon__fill--warn {
  background: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__fill--error {
  background: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__detail {
  min-width: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
  white-space: normal;
}
.dsh-sysmon__footer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__dot {
  flex: none;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--dsw-alias-state-success-primary);
}
.dsh-sysmon__footer--stale {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__footer--stale .dsh-sysmon__dot {
  background: var(--dsw-alias-state-warn-primary);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-sysmon__fill {
    transition: none;
  }
}
`

    function trimFixed(value, digits) {
      return value.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1')
    }

    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—'
      if (bytes < 1024) return `${Math.round(bytes)} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = bytes
      let unit = -1
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${trimFixed(value, digits)} ${units[unit]}`
    }

    function formatRate(bytesPerSecond) {
      if (typeof bytesPerSecond !== 'number' || !Number.isFinite(bytesPerSecond)) return '—'
      const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
      let value = Math.max(0, bytesPerSecond)
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      const digits = unit === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${trimFixed(value, digits)} ${units[unit]}`
    }

    function formatPercent(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return `${Math.round(value)}%`
    }

    function usageTone(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return ''
      if (value >= 90) return 'error'
      if (value >= 75) return 'warn'
      return ''
    }

    function Metric({ label, value, percent, details = [], tone = '' }) {
      const numeric = typeof percent === 'number' && Number.isFinite(percent)
      const width = numeric ? Math.max(0, Math.min(100, percent)) : null
      const valueClass = 'dsh-sysmon__value' + (tone ? ` dsh-sysmon__value--${tone}` : '')
      const children = [
        h('div', { key: 'head', className: 'dsh-sysmon__head' },
          h('span', { className: 'dsh-sysmon__label' }, label),
          h('span', { className: valueClass }, value)),
      ]
      if (width !== null) {
        children.push(h('div', { key: 'bar', className: 'dsh-sysmon__bar', 'aria-hidden': 'true' },
          h('span', {
            className: 'dsh-sysmon__fill' + (tone ? ` dsh-sysmon__fill--${tone}` : ''),
            style: { width: `${width}%` },
          })))
      }
      details.forEach((text, index) => {
        children.push(h('div', {
          key: `detail-${index}`,
          className: 'dsh-sysmon__detail',
          title: text,
        }, text))
      })
      return h('div', { className: 'dsh-sysmon__metric' }, children)
    }

    function useSystemSnapshot() {
      const [state, setState] = React.useState({ data: null, error: false, loading: true })

      React.useEffect(() => {
        let active = true
        let timer = null
        let controller = null

        async function poll() {
          controller = new AbortController()
          const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
          try {
            const response = await fetch(SNAPSHOT_ROUTE, {
              headers: { accept: 'application/json' },
              cache: 'no-store',
              signal: controller.signal,
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const payload = await response.json()
            if (!payload || typeof payload !== 'object' || typeof payload.ts !== 'number'
              || typeof payload.ready !== 'boolean') {
              throw new Error('Invalid snapshot')
            }
            if (active) {
              if (payload.ready) setState({ data: payload, error: false, loading: false })
              else setState(previous => ({ ...previous, error: false, loading: true }))
            }
          } catch {
            if (active) {
              setState(previous => ({ ...previous, error: true, loading: false }))
            }
          } finally {
            clearTimeout(abortTimer)
            if (active) timer = setTimeout(poll, POLL_MS)
          }
        }

        void poll()
        return () => {
          active = false
          if (timer !== null) clearTimeout(timer)
          controller?.abort()
        }
      }, [])

      return state
    }

    function SystemMonitorPanel({ t }) {
      const state = useSystemSnapshot()

      if (state.data === null) {
        const text = state.error ? t('error') : t('loading')
        return h(React.Fragment, null,
          h('style', null, STYLE),
          h('div', {
            className: 'dsh-sysmon dsh-sysmon--notice',
            role: 'status',
            'data-dsh-system-monitor': '',
          }, text))
      }

      const data = state.data
      const stale = state.error || data.stale === true
      const cpu = data.cpu ?? {}
      const memory = data.memory ?? {}
      const disks = Array.isArray(data.disks) ? data.disks : []
      const gpuState = data.gpu ?? {}
      const gpus = Array.isArray(gpuState.gpus) ? gpuState.gpus : []
      const gpuLoading = gpuState.source === 'loading'
      const network = data.network ?? {}
      const supportedNetwork = network.supported === true
      const networkError = network.error === true
      const hasNetworkReading = typeof network.downBps === 'number' || typeof network.upBps === 'number'

      const cpuValue = formatPercent(cpu.percent)
      const cpuModel = cpu.model || t('cpuUnknown')
      const cpuCores = t('coresDetail', { cores: cpu.cores ?? 0 })
      const memoryValue = formatPercent(memory.percent)
      const memoryDetail = t('memoryDetail', {
        used: formatBytes(memory.usedBytes),
        total: formatBytes(memory.totalBytes),
      })

      const sections = []

      sections.push(h(Metric, {
        key: 'cpu',
        label: t('cpu'),
        value: cpuValue,
        percent: cpu.percent,
        details: [cpuModel, cpuCores],
        tone: usageTone(cpu.percent),
      }))
      sections.push(h(Metric, {
        key: 'memory',
        label: t('memory'),
        value: memoryValue,
        percent: memory.percent,
        details: [memoryDetail],
        tone: usageTone(memory.percent),
      }))

      if (disks.length === 0) {
        sections.push(h(Metric, {
          key: 'disk-empty',
          label: t('disk'),
          value: '—',
          details: [t('noDisk')],
        }))
      } else {
        disks.forEach((disk, index) => {
          const diskDetail = t('diskDetail', {
            used: formatBytes(disk.usedBytes),
            total: formatBytes(disk.totalBytes),
          })
          sections.push(h(Metric, {
            key: `disk-${index}`,
            label: t('diskNamed', { id: disk.id || '—' }),
            value: formatPercent(disk.percent),
            percent: disk.percent,
            details: disk.label ? [disk.label, diskDetail] : [diskDetail],
            tone: usageTone(disk.percent),
          }))
        })
      }

      if (gpus.length === 0) {
        sections.push(h(Metric, {
          key: 'gpu-empty',
          label: t('gpu'),
          value: '—',
          details: [gpuLoading ? t('gpuLoading') : t('noGpu')],
        }))
      } else {
        gpus.forEach((gpu, index) => {
          const details = [gpu.name || t('gpu')]
          const parts = []
          if (typeof gpu.percent !== 'number' || !Number.isFinite(gpu.percent)) {
            if (gpuState.error !== true) parts.push(t('gpuNoUsage'))
          }
          if (typeof gpu.memoryUsedBytes === 'number' && Number.isFinite(gpu.memoryUsedBytes)
            && typeof gpu.memoryTotalBytes === 'number' && Number.isFinite(gpu.memoryTotalBytes)) {
            parts.push(t('vram', {
              used: formatBytes(gpu.memoryUsedBytes),
              total: formatBytes(gpu.memoryTotalBytes),
            }))
          }
          if (typeof gpu.temperatureC === 'number' && Number.isFinite(gpu.temperatureC)) {
            parts.push(`${trimFixed(gpu.temperatureC, 1)}°C`)
          }
          if (typeof gpu.powerW === 'number' && Number.isFinite(gpu.powerW)) {
            parts.push(`${trimFixed(gpu.powerW, 1)} W`)
          }
          if (parts.length > 0) details.push(parts.join(' · '))
          if (gpuState.error === true) details.push(t('gpuReadFailed'))
          sections.push(h(Metric, {
            key: `gpu-${index}`,
            label: gpus.length > 1 ? t('gpuIndexed', { index: index + 1 }) : t('gpu'),
            value: formatPercent(gpu.percent),
            percent: gpu.percent,
            details,
            tone: usageTone(gpu.percent),
          }))
        })
      }

      let networkValue
      let networkDetails
      if (!supportedNetwork) {
        networkValue = t('unavailable')
        networkDetails = [t('networkUnavailableDetail')]
      } else if (networkError) {
        networkValue = t('unavailable')
        networkDetails = [t('networkErrorDetail')]
      } else if (hasNetworkReading) {
        networkValue = t('networkValue', {
          down: formatRate(network.downBps),
          up: formatRate(network.upBps),
        })
        networkDetails = [t('networkSubtitle')]
      } else {
        networkValue = t('sampling')
        networkDetails = [t('networkSubtitle')]
      }
      sections.push(h(Metric, {
        key: 'network',
        label: t('network'),
        value: networkValue,
        details: networkDetails,
      }))

      const footerText = stale ? t('stale') : t('refreshNote', { seconds: POLL_MS / 1000 })
      sections.push(h('div', {
        key: 'footer',
        className: 'dsh-sysmon__footer' + (stale ? ' dsh-sysmon__footer--stale' : ''),
      },
      h('span', { className: 'dsh-sysmon__dot', 'aria-hidden': 'true' }),
      h('span', stale ? { role: 'status' } : null, footerText)))

      return h(React.Fragment, null,
        h('style', null, STYLE),
        h('div', {
          className: 'dsh-sysmon',
          role: 'group',
          'aria-label': t('groupAria', { seconds: POLL_MS / 1000 }),
          'data-dsh-system-monitor': '',
          'data-stale': stale ? '' : undefined,
        }, sections))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'system-monitor: dictionaries')
        const labelText = ctx.locale.bind(NS)
        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'system-monitor',
          order: 50,
          label: () => labelText('title'),
          locale: NS,
        }, SystemMonitorPanel))
      },
    }
  },
})
