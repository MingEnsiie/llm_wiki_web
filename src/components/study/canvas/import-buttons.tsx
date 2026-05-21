import { useRef } from "react"
import { useTranslation } from "react-i18next"
import { useAnnotationStore } from "@/stores/annotation-store"
import { extractAnnotationsFromImage } from "@/lib/annotation/image-vision"
import { importPdfAnnotations } from "@/lib/annotation/pdf-import"

interface ImportButtonsProps {
  sourcePath: string
}

export default function ImportButtons({ sourcePath }: ImportButtonsProps) {
  const { t } = useTranslation()
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const anns = await extractAnnotationsFromImage(file, sourcePath)
      const add = useAnnotationStore.getState().add
      for (const a of anns) await add(a)
      console.log(`[import] image: imported ${anns.length} annotation(s)`)
    } catch (err) {
      console.error("[import] image failed", err)
    }
  }

  const handlePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const anns = await importPdfAnnotations(buf, sourcePath)
      const add = useAnnotationStore.getState().add
      for (const a of anns) await add(a)
      console.log(`[import] pdf: imported ${anns.length} annotation(s)`)
    } catch (err) {
      console.error("[import] pdf failed", err)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => imageInputRef.current?.click()}
        className="flex h-8 items-center gap-1 rounded px-2 text-xs hover:bg-muted"
      >
        {t("study.import.image")}
      </button>
      <button
        type="button"
        onClick={() => pdfInputRef.current?.click()}
        className="flex h-8 items-center gap-1 rounded px-2 text-xs hover:bg-muted"
      >
        {t("study.import.pdf")}
      </button>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImage}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handlePdf}
      />
    </>
  )
}
