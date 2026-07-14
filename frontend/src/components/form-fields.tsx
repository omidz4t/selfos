import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { taggableTypes } from '@/relations'
import type { FormField, FormValues } from '@/form-builder/types'
import {
  relationLabel,
  relationConfigForField,
} from '@/form-builder/values'
import { findSectionByPath } from '@/sections'
import { ColorSwatchPicker } from '@/components/color-swatch-picker'
import { PersonIconPicker } from '@/components/person-icon-picker'
import { PersonPhotoPicker } from '@/components/person-photo-picker'
import { DateInput } from '@/components/date-input'
import { RelationAddButton } from '@/components/relation-add-button'
import { WalletNetworkSelect } from '@/components/wallet-network-select'
import {
  paymentDayHint,
  paymentDaySelectOptions,
} from '@/lib/payment-day'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type FormFieldsProps = {
  fields: FormField[]
  values: FormValues
  onChange: (name: string, value: string | boolean) => void
  variant?: 'default' | 'notion'
}

function RelationSelect({
  field,
  value,
  onChange,
  triggerClassName,
}: {
  field: FormField
  value: string
  onChange: (value: string) => void
  triggerClassName?: string
}) {
  const relation = relationConfigForField(field.name)
  const { data, isLoading } = useQuery({
    queryKey: ['relation-options', field.relationPath],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(relation?.path ?? field.relationPath!),
    enabled: Boolean(field.relationPath),
  })

  const options = data ?? []
  const labelFields = field.labelFields ?? relation?.labelFields ?? ['name']
  const relationPath = relation?.path ?? field.relationPath
  const relatedSection = relationPath ? findSectionByPath(relationPath) : undefined

  return (
    <div className="flex min-w-0 w-full max-w-full items-center gap-2">
      <Select value={value || undefined} onValueChange={onChange} disabled={isLoading}>
        <SelectTrigger
          className={cn(
            triggerClassName,
            'min-w-0 w-full max-w-full flex-1 overflow-hidden',
          )}
        >
          <SelectValue placeholder={`Select ${field.label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent position="popper" className="z-[100]">
          {options.map((row) => {
            const id = String(row.id ?? '')
            return (
              <SelectItem key={id} value={id}>
                {relationLabel(row, labelFields)}
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
      {relatedSection ? (
        <RelationAddButton
          section={relatedSection}
          onCreated={(record) => {
            const id = record.id
            if (id !== undefined && id !== null) {
              onChange(String(id))
            }
          }}
        />
      ) : null}
    </div>
  )
}

function TaggableIdSelect({
  values,
  onChange,
  triggerClassName,
}: {
  values: FormValues
  onChange: (value: string) => void
  triggerClassName?: string
}) {
  const taggableType = String(values.taggable_type ?? '')
  const config = taggableTypes.find((type) => type.value === taggableType)

  const { data, isLoading } = useQuery({
    queryKey: ['taggable-options', config?.path],
    queryFn: () => apiGet<Record<string, unknown>[]>(config!.path),
    enabled: Boolean(config?.path),
  })

  if (!config) {
    return (
      <Select disabled>
        <SelectTrigger className={triggerClassName}>
          <SelectValue placeholder="Select taggable type first" />
        </SelectTrigger>
      </Select>
    )
  }

  const options = data ?? []
  const relatedSection = findSectionByPath(config.path)

  return (
    <div className="flex items-center gap-2">
      <Select
        disabled={isLoading}
        value={String(values.taggable_id ?? '') || undefined}
        onValueChange={onChange}
      >
        <SelectTrigger className={cn(triggerClassName, 'min-w-0 flex-1')}>
          <SelectValue placeholder="Select record" />
        </SelectTrigger>
        <SelectContent position="popper" className="z-[100]">
          {options.map((row) => {
            const id = String(row.id ?? '')
            return (
              <SelectItem key={id} value={id}>
                {relationLabel(row, config.labelFields)}
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
      {relatedSection ? (
        <RelationAddButton
          section={relatedSection}
          onCreated={(record) => {
            const id = record.id
            if (id !== undefined && id !== null) {
              onChange(String(id))
            }
          }}
        />
      ) : null}
    </div>
  )
}

const notionFieldClass =
  'h-9 w-full min-w-0 max-w-full rounded-md border-border/70 bg-background shadow-none transition-colors focus-visible:border-foreground/30 focus-visible:ring-0'

const inlineFieldClass =
  'h-8 w-full min-w-0 max-w-full rounded-md border-border/70 bg-background text-sm shadow-none transition-colors focus-visible:border-foreground/30 focus-visible:ring-0'

type FormFieldInputProps = {
  field: FormField
  values: FormValues
  onChange: (name: string, value: string | boolean) => void
  variant?: 'default' | 'inline' | 'notion'
}

export function FormFieldInput({
  field,
  values,
  onChange,
  variant = 'default',
}: FormFieldInputProps) {
  const fieldClass =
    variant === 'inline'
      ? inlineFieldClass
      : variant === 'notion'
        ? notionFieldClass
        : undefined

  if (field.kind === 'person_icon') {
    return null
  }

  if (field.kind === 'person_photo') {
    return (
      <PersonPhotoPicker
        value={String(values.photo_blob_id ?? values[field.name] ?? '')}
        onChange={(value) => onChange(field.name, value)}
      />
    )
  }

  if (field.kind === 'emoji') {
    return (
      <PersonIconPicker
        emojiValue={String(values.emoji ?? '')}
        iconValue={String(values.icon ?? '')}
        onEmojiChange={(value) => onChange('emoji', value)}
        onIconChange={(value) => onChange('icon', value)}
      />
    )
  }

  if (field.kind === 'textarea') {
    return (
      <Textarea
        id={field.name}
        className={cn(
          fieldClass,
          variant === 'inline' && 'min-h-[72px] resize-y py-2 text-sm',
        )}
        value={String(values[field.name] ?? '')}
        onChange={(event) => onChange(field.name, event.target.value)}
        rows={3}
      />
    )
  }

  if (field.kind === 'boolean') {
    return (
      <div className="flex items-center gap-2">
        <Checkbox
          id={field.name}
          checked={Boolean(values[field.name])}
          onCheckedChange={(checked) => onChange(field.name, checked === true)}
        />
        <Label htmlFor={field.name} className="text-sm font-normal">
          Enabled
        </Label>
      </div>
    )
  }

  // Defensive: payment_day must never look like a bare integer field.
  if (field.name === 'payment_day') {
    const options =
      field.options && field.options.length > 0
        ? field.options
        : paymentDaySelectOptions()
    return (
      <div className="grid min-w-0 gap-1.5">
        <Select
          value={String(values[field.name] ?? '') || undefined}
          onValueChange={(value) => onChange(field.name, value)}
        >
          <SelectTrigger
            id={field.name}
            className={cn(
              fieldClass,
              'w-full min-w-0 max-w-full overflow-hidden',
            )}
          >
            <SelectValue placeholder="Select day (1st–31st)" />
          </SelectTrigger>
          <SelectContent
            position="popper"
            className="z-[100] max-h-72 max-w-[min(100vw-2rem,24rem)]"
          >
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {paymentDayHint(values[field.name])}
        </p>
      </div>
    )
  }

  if (field.kind === 'number') {
    return (
      <Input
        id={field.name}
        type="number"
        className={fieldClass}
        value={String(values[field.name] ?? '')}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    )
  }

  if (field.kind === 'date') {
    return (
      <DateInput
        id={field.name}
        className={fieldClass}
        value={String(values[field.name] ?? '')}
        onChange={(value) => onChange(field.name, value)}
        placeholder={`Pick ${field.label.toLowerCase()}`}
        allowClear={!field.required}
      />
    )
  }

  if (field.kind === 'secret') {
    return (
      <Input
        id={field.name}
        type="password"
        autoComplete="off"
        className={fieldClass}
        value={String(values[field.name] ?? '')}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    )
  }

  if (field.kind === 'relation') {
    return (
      <RelationSelect
        field={field}
        value={String(values[field.name] ?? '')}
        onChange={(value) => onChange(field.name, value)}
        triggerClassName={fieldClass}
      />
    )
  }

  if (field.name === 'taggable_id') {
    return (
      <TaggableIdSelect
        values={values}
        onChange={(value) => onChange(field.name, value)}
        triggerClassName={fieldClass}
      />
    )
  }

  if (field.kind === 'color') {
    return (
      <ColorSwatchPicker
        value={String(values[field.name] ?? '')}
        onChange={(color) => onChange(field.name, color)}
        allowClear={!field.required}
      />
    )
  }

  if (
    field.kind === 'select' &&
    (field.name === 'network' || field.name === 'wallet_network')
  ) {
    return (
      <WalletNetworkSelect
        id={field.name}
        value={String(values[field.name] ?? '')}
        onValueChange={(value) => onChange(field.name, value)}
        placeholder={`Select ${field.label.toLowerCase()}…`}
        className={fieldClass}
      />
    )
  }

  if (field.kind === 'select' || field.kind === 'taggable_type') {
    return (
      <Select
        value={String(values[field.name] ?? '') || undefined}
        onValueChange={(value) => onChange(field.name, value)}
      >
        <SelectTrigger
          className={cn(
            fieldClass,
            // Keep selects within the form width (default was w-fit).
            'w-full min-w-0 max-w-full overflow-hidden',
          )}
        >
          <SelectValue placeholder={`Select ${field.label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent
          position="popper"
          className="z-[100] max-w-[min(100vw-2rem,24rem)]"
        >
          {(field.options ?? []).map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  return (
    <Input
      id={field.name}
      className={fieldClass}
      value={String(values[field.name] ?? '')}
      onChange={(event) => onChange(field.name, event.target.value)}
    />
  )
}

export function FormFields({
  fields,
  values,
  onChange,
  variant = 'default',
}: FormFieldsProps) {
  const isNotion = variant === 'notion'
  const labelClass = isNotion
    ? 'text-xs font-medium text-muted-foreground'
    : undefined
  const groupGap = isNotion ? 'gap-1.5' : 'gap-2'
  const formGap = isNotion ? 'gap-5' : 'gap-4'

  const amountField = fields.find((field) => field.name === 'amount')
  const currencyField = fields.find((field) => field.name === 'currency')
  const walletNetworkField = fields.find(
    (field) => field.name === 'wallet_network' || field.name === 'network',
  )
  const walletAddressField = fields.find(
    (field) =>
      field.name === 'wallet_address' ||
      (field.name === 'address' && walletNetworkField?.name === 'network'),
  )
  const pairAmountCurrency = Boolean(amountField && currencyField)
  const pairWallet =
    Boolean(walletNetworkField && walletAddressField) &&
    // Prefer person wallet_* pairing; also wallets form network+address.
    (walletNetworkField?.name === 'wallet_network' ||
      walletNetworkField?.name === 'network')
  const pairedNames = new Set<string>([
    ...(pairAmountCurrency ? ['amount', 'currency'] : []),
    ...(pairWallet
      ? [walletNetworkField!.name, walletAddressField!.name]
      : []),
  ])

  return (
    <div className={cn('grid min-w-0 w-full max-w-full', formGap)}>
      {pairAmountCurrency && amountField && currencyField ? (
        <div className="grid min-w-0 w-full max-w-full gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,7.5rem)] sm:items-start">
          <div className={cn('grid min-w-0', groupGap)}>
            <Label htmlFor={amountField.name} className={labelClass}>
              {amountField.label}
              {amountField.required ? (isNotion ? '' : ' *') : ''}
            </Label>
            <FormFieldInput
              field={amountField}
              values={values}
              onChange={onChange}
              variant={variant}
            />
          </div>
          <div className={cn('grid min-w-0', groupGap)}>
            <Label htmlFor={currencyField.name} className={labelClass}>
              {currencyField.label}
              {currencyField.required ? (isNotion ? '' : ' *') : ''}
            </Label>
            <FormFieldInput
              field={currencyField}
              values={values}
              onChange={onChange}
              variant={variant}
            />
          </div>
        </div>
      ) : null}

      {pairWallet && walletNetworkField && walletAddressField ? (
        <div className="grid min-w-0 w-full max-w-full gap-3 sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] sm:items-start">
          <div className={cn('grid min-w-0', groupGap)}>
            <Label htmlFor={walletNetworkField.name} className={labelClass}>
              {walletNetworkField.label === 'Wallet Network'
                ? 'Network'
                : walletNetworkField.label}
              {walletNetworkField.required ? (isNotion ? '' : ' *') : ''}
            </Label>
            <FormFieldInput
              field={walletNetworkField}
              values={values}
              onChange={onChange}
              variant={variant}
            />
          </div>
          <div className={cn('grid min-w-0', groupGap)}>
            <Label htmlFor={walletAddressField.name} className={labelClass}>
              {walletAddressField.label === 'Wallet Address'
                ? 'Address'
                : walletAddressField.label}
              {walletAddressField.required ? (isNotion ? '' : ' *') : ''}
            </Label>
            <FormFieldInput
              field={walletAddressField}
              values={values}
              onChange={onChange}
              variant={variant}
            />
          </div>
        </div>
      ) : null}

      {fields.map((field) => {
        if (field.kind === 'person_icon') {
          return null
        }
        if (pairedNames.has(field.name)) {
          return null
        }

        return (
          <div key={field.name} className={cn('grid min-w-0', groupGap)}>
            <Label htmlFor={field.name} className={labelClass}>
              {field.kind === 'emoji'
                ? 'Avatar'
                : field.kind === 'person_photo'
                  ? 'Profile photo'
                  : field.name === 'payment_day'
                    ? 'Payment day (1st–31st)'
                    : field.label}
              {field.required ? (isNotion ? '' : ' *') : ''}
            </Label>
            <FormFieldInput
              field={field}
              values={values}
              onChange={onChange}
              variant={variant}
            />
          </div>
        )
      })}
    </div>
  )
}