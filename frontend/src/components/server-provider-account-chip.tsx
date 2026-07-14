import { relationLabel } from '@/form-builder/values'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { AzureBrandIcon } from '@/lib/azure-brand'
import { HetznerBrandIcon } from '@/lib/hetzner-brand'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { OvhBrandIcon } from '@/lib/ovh-brand'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import type { ServerProviderBinding } from '@/lib/server-provider-link'

type ServerProviderAccountChipProps = {
  binding: ServerProviderBinding
}

export function ServerProviderAccountChip({
  binding,
}: ServerProviderAccountChipProps) {
  const label = relationLabel(binding.record, binding.labelFields)
  const brand = brandForProviderSection(binding.sectionId)

  if (binding.kind === 'linode') {
    return (
      <EntityRelationPropertyLink
        sectionId={binding.sectionId}
        recordId={binding.recordId}
        leading={<LinodeBrandIcon size="md" />}
        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#00b050]/30 bg-[#00b050]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#00b050]/45 hover:bg-[#00b050]/15"
      >
        {label}
      </EntityRelationPropertyLink>
    )
  }

  if (binding.kind === 'hetzner') {
    return (
      <EntityRelationPropertyLink
        sectionId={binding.sectionId}
        recordId={binding.recordId}
        leading={<HetznerBrandIcon size="md" />}
        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#d50c2d]/30 bg-[#d50c2d]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#d50c2d]/45 hover:bg-[#d50c2d]/15"
      >
        {label}
      </EntityRelationPropertyLink>
    )
  }

  if (binding.kind === 'ovh') {
    return (
      <EntityRelationPropertyLink
        sectionId={binding.sectionId}
        recordId={binding.recordId}
        leading={<OvhBrandIcon size="md" />}
        className={brand?.accountLinkChipClass}
      >
        {label}
      </EntityRelationPropertyLink>
    )
  }

  return (
    <EntityRelationPropertyLink
      sectionId={binding.sectionId}
      recordId={binding.recordId}
      leading={<AzureBrandIcon size="md" />}
      className={brand?.accountLinkChipClass}
    >
      {label}
    </EntityRelationPropertyLink>
  )
}