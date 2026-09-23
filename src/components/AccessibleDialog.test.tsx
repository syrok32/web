import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { AccessibleDialog } from './AccessibleDialog'

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Открыть</button>
      {open && (
        <AccessibleDialog titleId="dialog-title" onClose={() => setOpen(false)}>
          <h2 id="dialog-title">Настройки</h2>
          <button type="button">Первое действие</button>
          <button type="button" onClick={() => setOpen(false)}>Закрыть</button>
        </AccessibleDialog>
      )}
    </>
  )
}

describe('AccessibleDialog', () => {
  it('labels the modal, traps focus, closes on Escape and restores the trigger', () => {
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Открыть' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Настройки' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('button', { name: 'Первое действие' })).toHaveFocus()

    screen.getByRole('button', { name: 'Закрыть' }).focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'Первое действие' })).toHaveFocus()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})
