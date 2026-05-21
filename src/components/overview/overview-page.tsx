import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { CourseList } from "@/components/course/course-list"
import { CourseSourceManager } from "@/components/course/course-source-manager"

export function OverviewPage() {
  return (
    <div className="h-full w-full">
      <ResizablePanelGroup direction="horizontal" className="h-full">
        <ResizablePanel defaultSize={32} minSize={20}>
          <CourseList />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel defaultSize={68} minSize={40}>
          <CourseSourceManager />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
