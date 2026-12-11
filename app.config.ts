export default defineAppConfig({
  ui: {
    button: {
      slots: { base: 'cursor-pointer rounded-[2px] tracking-normal' },
      variants: { size: { sm: { base: 'text-sm' } } },
    },
    input: { slots: { base: 'rounded-[2px]' } },
    textarea: { slots: { base: 'rounded-[2px]' } },
    select: { slots: { base: 'rounded-[2px]' } },
    selectMenu: { slots: { base: 'rounded-[2px]' } },
    formField: {
      slots: { labelWrapper: 'flex-wrap', label: 'shrink-0', hint: 'text-xs' },
    },
    dropdownMenu: {
      slots: { item: 'cursor-pointer data-disabled:cursor-not-allowed' },
    },
    colors: {
      primary: 'amber',
      secondary: 'emerald',
      success: 'emerald',
      info: 'sky',
      warning: 'orange',
      error: 'red',
      neutral: 'slate',
    },
  },
})
