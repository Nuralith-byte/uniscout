import { useId, useState, type InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import Icon from '../components/Icon'
import { useTitle } from '../components/states'
import { useT } from '../i18n'
import { form, formProblems, LONGEST, type Field, type FormProblem } from '../lib/form'
import { profile } from '../lib/profile'
import { useStore } from '../lib/store'

const GROUPS: { id: 'personal' | 'education' | 'exams'; fields: Field[] }[] = [
  { id: 'personal', fields: ['lastName', 'firstName', 'born', 'citizenship', 'email', 'phone', 'address'] },
  { id: 'education', fields: ['school', 'graduation', 'major'] },
  { id: 'exams', fields: ['ieltsDate', 'exams'] },
]

/** Какую клавиатуру открыть на телефоне и что браузер может подставить сам. */
const INPUTS: Partial<Record<Field, InputHTMLAttributes<HTMLInputElement>>> = {
  lastName: { autoComplete: 'family-name' },
  firstName: { autoComplete: 'given-name' },
  born: { type: 'date', autoComplete: 'bday' },
  citizenship: { autoComplete: 'country-name' },
  email: { type: 'email', autoComplete: 'email' },
  phone: { type: 'tel', autoComplete: 'tel' },
  graduation: { inputMode: 'numeric', maxLength: 4 },
  ieltsDate: { type: 'date' },
}

function Row({ name, problem }: { name: Field; problem?: FormProblem }) {
  const t = useT()
  const saved = useStore(form)
  const id = useId()
  const [typing, setTyping] = useState(false)
  // Пока человек пишет, не ругаем: слово ещё не закончено
  const wrong = !typing && problem && problem.kind !== 'empty' ? t.agent.errors[problem.kind === 'cyrillic' ? 'cyrillic' : name] : null
  return (
    <div className="row">
      <label htmlFor={id}>{t.agent.fields[name]}</label>
      <input
        id={id}
        className="input"
        maxLength={LONGEST}
        value={saved[name]}
        aria-invalid={wrong !== null}
        aria-describedby={`${id}-hint`}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        onChange={(event) => form.set({ ...saved, [name]: event.target.value })}
        {...INPUTS[name]}
      />
      <p id={`${id}-hint`} className={wrong ? 'note bad' : 'note'}>
        {wrong ?? t.agent.hints[name]}
      </p>
    </div>
  )
}

export default function Form() {
  const t = useT()
  const saved = useStore(form)
  const me = useStore(profile)
  const problems = formProblems(saved, me)
  useTitle(t.agent.form)

  return (
    <>
      <Link to="/agent" className="back">
        <Icon name="back" size={18} />
        {t.agent.title}
      </Link>
      <h1>{t.agent.form}</h1>
      <p className="lead">{t.agent.formLead}</p>
      <p className="form-left" role="status">
        <Icon name={problems.length ? 'todo' : 'check'} />
        {problems.length ? t.agent.fieldsLeft(problems.length) : t.agent.formDone}
      </p>
      {GROUPS.map(({ id, fields }) => (
        <section key={id} className="panel form">
          <h2>{t.agent.groups[id]}</h2>
          <div>
            {fields
              // Дату IELTS спрашиваем у тех, кто его сдал
              .filter((name) => name !== 'ieltsDate' || me.ielts !== null || saved.ieltsDate)
              .map((name) => (
                <Row key={name} name={name} problem={problems.find((one) => one.field === name)} />
              ))}
          </div>
        </section>
      ))}
      <p className="note mt-4">{t.agent.formSecret}</p>
    </>
  )
}
