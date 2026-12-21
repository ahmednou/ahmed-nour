export const EGYPT_GRADES = [
  { id: '4p', label: 'الصف الرابع الابتدائي', short: '٤ب', stage: 'primary' },
  { id: '5p', label: 'الصف الخامس الابتدائي', short: '٥ب', stage: 'primary' },
  { id: '6p', label: 'الصف السادس الابتدائي', short: '٦ب', stage: 'primary' },
  { id: '1m', label: 'الصف الأول الإعدادي', short: '١ع', stage: 'prep' },
  { id: '2m', label: 'الصف الثاني الإعدادي', short: '٢ع', stage: 'prep' },
  { id: '3m', label: 'الصف الثالث الإعدادي', short: '٣ع', stage: 'prep' },
  { id: '1s', label: 'الصف الأول الثانوي', short: '١ث', stage: 'secondary' },
  { id: '2s', label: 'الصف الثاني الثانوي', short: '٢ث', stage: 'secondary' },
  { id: '3s', label: 'الصف الثالث الثانوي', short: '٣ث', stage: 'secondary' }
];

export function getGradeLabel(idOrLabel) {
  const found = EGYPT_GRADES.find((g) => g.id === idOrLabel || g.label === idOrLabel || g.short === idOrLabel);
  return found ? found.label : String(idOrLabel != null ? idOrLabel : '');
}
