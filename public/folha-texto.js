// A seleção e a área de transferência pertencem à janela em que a pessoa escreve.
const libraries = new WeakMap()

function loadQuill(doc, formats) {
  if (libraries.has(doc)) return libraries.get(doc)
  const request = new Promise((resolve, reject) => {
    const script = doc.createElement('script')
    script.src = '/quill.js'
    script.onerror = () => {
      libraries.delete(doc)
      reject(new Error('Editor indisponível'))
    }
    script.onload = () => {
      const Quill = doc.defaultView?.Quill
      if (!Quill) return reject(new Error('A folha foi fechada'))
      const { ClassAttributor, Scope } = Quill.import('parchment')
      for (const name of ['font', 'size', 'color', 'background', 'align']) {
        Quill.register(new ClassAttributor(name, 'ql-' + name, {
          scope: name === 'align' ? Scope.BLOCK : Scope.INLINE,
          whitelist: formats[name],
        }), true)
      }
      resolve(Quill)
    }
    doc.head.appendChild(script)
  })
  libraries.set(doc, request)
  return request
}

export async function openTextEditor(container, formats, label, changed, selection) {
  const Quill = await loadQuill(container.ownerDocument, formats)
  if (!container.isConnected) return
  const editor = new Quill(container, {
    formats: Object.keys(formats),
    modules: {
      toolbar: false,
      history: { delay: 650, maxStack: 80 },
      uploader: { mimetypes: [] },
    },
  })
  const { root, history } = editor
  root.setAttribute('role', 'textbox')
  root.setAttribute('aria-label', label)
  root.setAttribute('aria-multiline', 'true')
  root.lang = 'pt-BR'

  function refresh() {
    const range = editor.getSelection()
    selection({
      active: range ? editor.getFormat(range) : {},
      undo: history.stack.undo.length > 0,
      redo: history.stack.redo.length > 0,
    })
  }

  function publish(type, event, previous, source) {
    if (type === 'text-change' && source === 'user') changed(editor.getContents())
    if (source !== 'silent' && (type === 'text-change' || event)) refresh()
  }
  editor.on('editor-change', publish)

  function focus() {
    editor.focus({ preventScroll: true })
  }

  function command(name, value) {
    focus()
    const range = editor.getSelection()
    if (!range) return
    history.cutoff()
    if (name === 'undo' || name === 'redo') {
      history[name]()
    } else if (name === 'clean') {
      if (range.length) {
        editor.removeFormat(range.index, range.length, 'user')
      } else {
        const [line, offset] = editor.getLine(range.index)
        editor.removeFormat(range.index - offset, line.length() - 1, 'user')
        for (const attr of Object.keys(editor.getFormat())) editor.format(attr, false, 'user')
      }
    } else {
      editor.format(name, value, 'user')
    }
    history.cutoff()
    refresh()
  }

  return {
    command, focus,
    show(delta) {
      // Uma edição vinda da outra aba substitui apenas a parte que mudou.
      const Delta = Quill.import('delta')
      const diff = editor.getContents().diff(new Delta(delta.ops))
      if (!diff.length()) return
      history.cutoff()
      editor.updateContents(diff, 'api')
      history.cutoff()
    },
    start(delta) {
      editor.setContents(delta, 'silent')
      history.clear()
      refresh()
    },
    enable(enabled) { editor.enable(enabled) },
    dispose() {
      editor.off('editor-change', publish)
      editor.scroll.observer.disconnect()
      container.replaceChildren()
    },
  }
}
