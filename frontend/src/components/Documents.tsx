import { useState } from 'react'
import { useT } from '../i18n'
import { updateApplication, type Application, type Doc } from '../lib/applications'
import Icon from './Icon'

/** Документы заявки: отметить готовый, убрать лишний, добавить свой. */
export default function Documents({ app }: { app: Application }) {
  const t = useT()
  const [name, setName] = useState('')
  const save = (docs: Doc[]) => updateApplication(app, { docs })
  const add = () => {
    if (!name.trim()) return
    save([...app.docs, { id: `own-${Date.now()}`, name: name.trim(), done: false }])
    setName('')
  }
  return (
    <>
      <ul className="ticks struck">
        {app.docs.map((doc) => {
          const title = doc.name ?? t.applications.docNames[doc.id] ?? doc.id
          return (
            <li key={doc.id}>
              <label>
                <input
                  type="checkbox"
                  checked={doc.done}
                  onChange={() => save(app.docs.map((one) => (one === doc ? { ...doc, done: !doc.done } : one)))}
                />
                <span>{title}</span>
              </label>
              <button
                type="button"
                className="icon-btn"
                aria-label={t.applications.removeDoc(title)}
                title={t.applications.removeDoc(title)}
                onClick={() => save(app.docs.filter((one) => one !== doc))}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          )
        })}
      </ul>
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <input
          className="input"
          value={name}
          maxLength={80}
          placeholder={t.applications.addDoc}
          aria-label={t.applications.addDoc}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn quiet" aria-label={t.applications.add} title={t.applications.add}>
          <Icon name="plus" size={18} />
        </button>
      </form>
    </>
  )
}
