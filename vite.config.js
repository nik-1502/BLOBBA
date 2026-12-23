import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'blobba-build-version',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const html = bundle['index.html']
        if (!html || html.type !== 'asset') return
        const version = createHash('sha256')
          .update(Object.keys(bundle).sort().join('\n'))
          .update(String(html.source))
          .digest('hex')
        html.source = String(html.source).replace('</head>', '    <meta name="blobba-build" content="' + version + '">\n  </head>')
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
      },
    },
  }],
  server: {
    watch: {
      ignored: ['**/tmp/**'],
    },
  },
})
