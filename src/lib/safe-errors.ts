const PROVIDER_ISSUES: Record<string, string> = {
  rate_limited: 'Площадка временно ограничила запросы. Повторите позже',
  platform_unavailable: 'Площадка временно недоступна',
  provider_unavailable: 'Площадка временно недоступна',
  provider_timeout: 'Площадка не ответила вовремя. Повторите позже',
  provider_error: 'Площадка вернула ошибку. Повторите позже',
  invalid_target: 'Ссылка больше недоступна или не поддерживается',
  not_found: 'Материал не найден или удалён',
  private_content: 'Материал недоступен из-за настроек приватности',
  account_banned: 'Аккаунт заблокирован на площадке',
  auth_required: 'Площадка требует повторного подключения аккаунта',
  insufficient_credits: 'Недостаточно кредитов для продолжения сбора',
}

const ACCOUNT_ERRORS: Record<string, string> = {
  account_banned: 'Аккаунт заблокирован на площадке',
  banned: 'Аккаунт заблокирован на площадке',
  private_account: 'Аккаунт закрыт настройками приватности',
  not_found: 'Аккаунт не найден или удалён',
  auth_required: 'Требуется повторно подключить аккаунт',
  rate_limited: 'Площадка временно ограничила запросы',
  provider_timeout: 'Площадка не ответила вовремя',
  provider_error: 'Площадка временно не смогла обработать запрос',
}

export function safeProviderIssueMessage(code: string | null | undefined, _raw?: unknown): string {
  return code && PROVIDER_ISSUES[code] ? PROVIDER_ISSUES[code] : 'Не удалось обработать часть данных площадки'
}

export function safeAccountErrorMessage(code: string | null | undefined, _raw?: unknown): string {
  return code && ACCOUNT_ERRORS[code] ? ACCOUNT_ERRORS[code] : 'Последний сбор завершился с ошибкой'
}

export function safeApiErrorMessage(
  error: { status?: number; message?: string } | null | undefined,
  fallback = 'Не удалось выполнить операцию',
): string {
  if (error?.status === 400 || error?.status === 422) return 'Проверьте введённые данные'
  if (error?.status === 401) return 'Сессия истекла. Войдите снова'
  if (error?.status === 402) return 'Недостаточно кредитов для этого действия'
  if (error?.status === 403) return 'Недостаточно прав для этого действия'
  if (error?.status === 404) return 'Запрошенные данные не найдены'
  if (error?.status === 409) return 'Возник конфликт данных. Обновите страницу и повторите'
  if (error?.status === 429) return 'Слишком много запросов. Повторите позже'
  if (error?.status && error.status >= 500) return 'Ошибка сервера. Попробуйте повторить позже'
  return fallback
}
