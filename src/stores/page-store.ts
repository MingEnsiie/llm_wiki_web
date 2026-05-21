/**
 * Phase 2 page navigation state.
 *
 * The existing App.tsx already has its own view switching (search/graph/
 * chat/settings); this store layers two new top-level pages on top:
 * `overview` (replaces welcome screen for an open project) and `study`
 * (the canvas + mindmap + flashcards experience).
 *
 * Phase A wires the overview page; Phase B wires study. They both read
 * `activeCourseSlug` so the overview's course filter and the study
 * page's "back to course" both stay in sync.
 */
import { create } from "zustand"

export type StudyTab = "canvas" | "mindmap" | "flashcards"

export type Phase2Page = "overview" | "study" | null

interface PageState {
  page: Phase2Page
  /** Slug of the course the user has currently filtered to. null = "all". */
  activeCourseSlug: string | null
  /** Currently selected source (project-absolute path) for the study page. */
  activeSourcePath: string | null
  /** Currently selected concept (project-absolute path) for the study page. */
  activeConceptPath: string | null
  /** Which tab is showing inside the study page. */
  studyTab: StudyTab

  setPage: (page: Phase2Page) => void
  setActiveCourse: (slug: string | null) => void
  setActiveSource: (path: string | null) => void
  setActiveConcept: (path: string | null) => void
  setStudyTab: (tab: StudyTab) => void
  /** Convenience: jump to the study page focused on a particular target. */
  openStudy: (opts: {
    sourcePath?: string | null
    conceptPath?: string | null
    tab?: StudyTab
  }) => void
}

export const usePageStore = create<PageState>((set) => ({
  page: null,
  activeCourseSlug: null,
  activeSourcePath: null,
  activeConceptPath: null,
  studyTab: "canvas",

  setPage: (page) => set({ page }),
  setActiveCourse: (slug) => set({ activeCourseSlug: slug }),
  setActiveSource: (path) => set({ activeSourcePath: path }),
  setActiveConcept: (path) => set({ activeConceptPath: path }),
  setStudyTab: (tab) => set({ studyTab: tab }),
  openStudy: ({ sourcePath, conceptPath, tab }) =>
    set((s) => ({
      page: "study",
      activeSourcePath: sourcePath ?? s.activeSourcePath,
      activeConceptPath: conceptPath ?? s.activeConceptPath,
      studyTab: tab ?? s.studyTab,
    })),
}))
