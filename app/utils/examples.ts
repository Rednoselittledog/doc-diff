/** Sample documents, oldest version first. The first and last are compared; any others wait in the tray. */
export const EXAMPLES = {
  contract: { label: 'Contract', hint: '2 Word files', files: ['contract-before.docx', 'contract-after.docx'] },
  drafts: { label: 'Four drafts', hint: 'pick any two', files: ['policy-draft-1.docx', 'policy-draft-2.docx', 'policy-draft-3.docx', 'policy-final.docx'] },
  handbook: { label: 'Long PDF', hint: '8 and 10 pages', files: ['handbook-2025.pdf', 'handbook-2026.pdf'] },
} as const
export type Example = keyof typeof EXAMPLES
