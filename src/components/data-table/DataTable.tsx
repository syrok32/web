// DataTable.tsx — таблица кабинета на TanStack Table + shadcn Table (ADR-005, дизайн-спека D4).
// Сортировка кликом по заголовку, сортировка/страница в URL, видимость колонок (localStorage),
// пагинация 25/50/100, клик по строке, отдельные состояния «нет данных» и «ничего не найдено».
// Используется v8-совместимый вход @tanstack/react-table/legacy, который пакет v9 поставляет
// для миграции; переход на нативный useTable v9 — отдельной задачей.
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { flexRender, type RowData } from '@tanstack/react-table'
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui-kit/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui-kit/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui-kit/table'
import {
  TABLE_PAGE_SIZES,
  readColumnVisibility,
  useTableUrlState,
  writeColumnVisibility,
  type PageSize,
  type SortState,
} from './url-state'

/** Подсказки колонке: выравнивание/моно-цифры, подпись в меню «Колонки», можно ли скрыть. */
export interface ColumnMeta {
  label?: string
  numeric?: boolean
  hideable?: boolean
  className?: string
}

export type DataColumn<T extends RowData> = LegacyColumnDef<T, unknown> & { id: string; meta?: ColumnMeta }

interface DataTableProps<T extends RowData> {
  /** ключ для запоминания видимости колонок */
  tableId: string
  columns: DataColumn<T>[]
  data: T[]
  getRowId: (row: T) => string
  defaultSort?: SortState
  onRowClick?: (row: T) => void
  /** слева над таблицей (итоги, чипы фильтров) */
  toolbar?: ReactNode
  /** данных нет вообще (первый запуск) */
  empty?: ReactNode
  /** под фильтры ничего не подошло */
  noResults?: ReactNode
  /**
   * Скрыть подвал со страницами. Нужен превью-таблицам, которым отдают срез
   * данных: подвал считает только выданные строки и писал «1–12 из 12» под
   * заголовком «123 всего» — выглядело как противоречие, а не как превью.
   */
  hideFooter?: boolean
}

const metaOf = <T extends RowData>(c: { columnDef: LegacyColumnDef<T, unknown> }): ColumnMeta =>
  ((c.columnDef as { meta?: ColumnMeta }).meta ?? {}) as ColumnMeta

export function DataTable<T extends RowData>({
  tableId,
  columns,
  data,
  getRowId,
  defaultSort,
  onRowClick,
  toolbar,
  empty,
  noResults,
  hideFooter = false,
}: DataTableProps<T>) {
  const url = useTableUrlState(defaultSort)
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => readColumnVisibility(tableId))
  const sorting = useMemo(() => (url.sort ? [url.sort] : []), [url.sort])

  const table = useLegacyTable<T>({
    data,
    columns,
    getRowId: (row: T) => getRowId(row),
    state: {
      sorting,
      pagination: { pageIndex: url.page, pageSize: url.size },
      columnVisibility: visibility,
    },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      url.setSort(next[0] ?? null)
    },
    onPaginationChange: (updater) => {
      const cur = { pageIndex: url.page, pageSize: url.size }
      const next = typeof updater === 'function' ? updater(cur) : updater
      if (next.pageSize !== cur.pageSize) url.setSize(next.pageSize as PageSize)
      else url.setPage(next.pageIndex)
    },
    onColumnVisibilityChange: (updater) => {
      const next = typeof updater === 'function' ? updater(visibility) : updater
      setVisibility(next)
      writeColumnVisibility(tableId, next)
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  })

  const total = data.length
  const pageRows = table.getRowModel().rows
  const from = total === 0 ? 0 : url.page * url.size + 1
  const to = Math.min(total, (url.page + 1) * url.size)
  const pageCount = Math.max(1, Math.ceil(total / url.size))
  const hideable = table.getAllLeafColumns().filter((c) => metaOf(c).hideable !== false && metaOf(c).label)

  if (total === 0 && empty) return <>{empty}</>

  return (
    <div className="flex flex-col gap-3" data-slot="data-table">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{toolbar}</div>
        {hideable.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Columns3 />
              Колонки
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              {/* Base UI: подпись меню обязана жить внутри группы */}
              <DropdownMenuGroup>
                <DropdownMenuLabel>Показывать колонки</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {hideable.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v: boolean) => c.toggleVisibility(!!v)}
                  >
                    {metaOf(c).label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card text-card-foreground">
        <Table className="text-[13px]">
          <TableHeader className="sticky top-0 z-[1] bg-muted/60 backdrop-blur">
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="hover:bg-transparent">
                {hg.headers.map((h) => {
                  const m = metaOf(h.column)
                  const sorted = h.column.getIsSorted()
                  const canSort = h.column.getCanSort()
                  return (
                    <TableHead
                      key={h.id}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                      className={cn('h-10 text-xs font-medium text-muted-foreground', m.numeric && 'text-right', m.className)}
                    >
                      {h.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
                            m.numeric && 'flex-row-reverse',
                          )}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {pageRows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={table.getVisibleLeafColumns().length} className="py-10 text-center text-muted-foreground">
                  {noResults ?? 'Ничего не найдено под выбранные фильтры — сбросьте часть условий'}
                </TableCell>
              </TableRow>
            ) : (
              pageRows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn('h-11', onRowClick && 'cursor-pointer')}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell) => {
                    const m = metaOf(cell.column)
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(m.numeric && 'text-right font-mono tabular-nums', m.className)}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {!hideFooter && (
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-mono tabular-nums">
          {from}–{to} из {total}
        </span>
        <div className="flex items-center gap-1">
          <span className="mr-1">Строк на странице</span>
          {TABLE_PAGE_SIZES.map((s) => (
            <Button key={s} size="sm" variant={url.size === s ? 'secondary' : 'ghost'} onClick={() => url.setSize(s)}>
              {s}
            </Button>
          ))}
          <span className="mx-2 font-mono tabular-nums">
            {url.page + 1} / {pageCount}
          </span>
          <Button size="icon-sm" variant="outline" aria-label="Предыдущая страница" disabled={url.page === 0} onClick={() => url.setPage(url.page - 1)}>
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Следующая страница"
            disabled={url.page + 1 >= pageCount}
            onClick={() => url.setPage(url.page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      )}
    </div>
  )
}
