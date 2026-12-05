import { Badge } from '@mantine/core'

import {
  findProgrammingLanguage,
  programmingLanguageIcon,
} from '../../../shared/programming_languages'

type ProgrammingLanguageProps = {
  code: string
}

export default function ProgrammingLanguage({ code }: ProgrammingLanguageProps) {
  const language = findProgrammingLanguage(code)
  const icon = language && programmingLanguageIcon(language.code)
  return (
    <Badge
      leftSection={icon && <img alt='' height={14} src={icon} width={14} />}
      tt='none'
      variant='light'
    >
      {language?.name ?? code}
    </Badge>
  )
}
