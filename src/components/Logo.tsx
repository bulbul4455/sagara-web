import Image from 'next/image'
import Link from 'next/link'

type LogoProps = {
  /** Tinggi & lebar logo dalam pixel */
  size?: number
  /** Tampilkan wordmark "SAGARA" di samping logo */
  showText?: boolean
  textClassName?: string
  className?: string
  href?: string
  priority?: boolean
}

export default function Logo({
  size = 40,
  showText = true,
  textClassName = 'font-bold text-xl',
  className = '',
  href,
  priority = false,
}: LogoProps) {
  const content = (
    <>
      <Image
        src="/Logo-Sagara-png.png"
        alt="Logo SAGARA"
        width={size}
        height={size}
        priority={priority}
        className="object-contain shrink-0"
      />
      {showText && <span className={textClassName}>SAGARA</span>}
    </>
  )

  const classes = `inline-flex items-center gap-2 ${className}`

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    )
  }

  return <div className={classes}>{content}</div>
}
