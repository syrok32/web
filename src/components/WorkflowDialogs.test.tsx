import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/lib/toast'
import { InviteModal } from '@/screens/Account'
import { SheetsImportModal } from './Mvp'
import { ProductModal } from '@/screens/Products'

describe('creator workflow dialogs', () => {
  it('labels the invite form and supports Escape', () => {
    const onClose = vi.fn()
    render(<InviteModal onClose={onClose} onCreate={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Новая ссылка' })
    expect(screen.getByLabelText('Email получателя')).toHaveAttribute('type', 'email')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('gives the sheets import modal an accessible title and Escape dismissal', () => {
    const onClose = vi.fn()
    render(<ToastProvider><SheetsImportModal onClose={onClose} /></ToastProvider>)
    const dialog = screen.getByRole('dialog', { name: /Импорт из Google Sheets/ })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('traps product modal focus and supports Escape dismissal', () => {
    const onClose = vi.fn()
    render(<ToastProvider><ProductModal product={null} onClose={onClose} onSaved={vi.fn()} /></ToastProvider>)
    const dialog = screen.getByRole('dialog', { name: 'Добавить продукт' })
    const close = screen.getByRole('button', { name: 'Закрыть' })
    const cancel = screen.getByRole('button', { name: 'Отмена' })
    cancel.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
