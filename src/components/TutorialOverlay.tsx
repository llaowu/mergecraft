import { useEffect, useMemo, useState } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@utils/index'

export interface TutorialStep {
  id: string
  title: string
  description: string
  highlight?: string
  media?: {
    type: 'image' | 'emoji' | 'icon'
    content: string
  }
  actionLabel?: string
}

const DEFAULT_TUTORIAL: TutorialStep[] = [
  {
    id: 'welcome',
    title: '欢迎来到 MergeCraft 🎉',
    description:
      '在这里你可以使用自定义素材创作属于你的合成小游戏，也可以游玩、分享他人的作品，挑战公开赛排名！',
    media: { type: 'emoji', content: '🎨🎮' },
  },
  {
    id: 'gameplay',
    title: '合成玩法怎么玩？',
    description:
      '点击或按空格投放顶部的素材。相同等级的两个素材碰撞时会合成更高级的素材，获得分数！当素材堆超过红色警戒线时游戏结束。',
    media: { type: 'emoji', content: '🍒→🍓→🍇→🍉' },
    highlight: '目标：不断合成升级，冲击最高分！',
  },
  {
    id: 'materials',
    title: '素材库：自由选用与创作',
    description:
      '从"素材库"中挑选官方或玩家分享的素材包，一键应用到游戏中。你也可以上传自己的图像，编辑每个等级的素材，打造独一无二的主题！',
    media: { type: 'emoji', content: '🖼️✨' },
  },
  {
    id: 'editor',
    title: '编辑 & 发布作品',
    description:
      '在"编辑器"里调整合成顺序、素材大小、重力等参数。满意后可发布为作品，设置公开后所有玩家都能看到并游玩。',
    media: { type: 'emoji', content: '🛠️🚀' },
  },
  {
    id: 'tournaments',
    title: '公开赛 & 排行榜',
    description:
      '参加官方或社区发起的公开赛，在指定作品中角逐分数。排行榜实时更新，争取上榜赢得荣誉与奖励！',
    media: { type: 'emoji', content: '🏆⚔️' },
  },
  {
    id: 'offline',
    title: '离线游玩 & 保存',
    description:
      '遇到喜欢的作品？点击"下载离线版"，生成一个单文件 HTML，保存在本地随时可以离线游玩，无需联网！',
    media: { type: 'emoji', content: '📥💻' },
  },
  {
    id: 'done',
    title: '准备好开始创作了吗？',
    description:
      '随时可以在右上角的设置中重新回顾本教程。现在先玩一局经典模式，感受一下吧～',
    media: { type: 'emoji', content: '🎯💪' },
    actionLabel: '开始体验',
  },
]

interface TutorialProps {
  open: boolean
  steps?: TutorialStep[]
  onClose: () => void
  onComplete?: () => void
  version?: number
}

export function TutorialOverlay({
  open,
  steps = DEFAULT_TUTORIAL,
  onClose,
  onComplete,
}: TutorialProps) {
  const [index, setIndex] = useState(0)
  const step = steps[index]

  useEffect(() => {
    if (open) setIndex(0)
  }, [open])

  const canPrev = index > 0
  const canNext = index < steps.length - 1
  const progress = useMemo(
    () => Math.round(((index + 1) / steps.length) * 100),
    [index, steps.length]
  )

  if (!open) return null

  const goNext = () => {
    if (canNext) {
      setIndex((i) => i + 1)
    } else {
      onComplete?.()
      onClose()
    }
  }

  const goPrev = () => {
    if (canPrev) setIndex((i) => i - 1)
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        <button
          type="button"
          className="absolute top-3 right-3 z-10 btn-ghost !p-2 text-surface-500 hover:text-surface-700"
          onClick={onClose}
          aria-label="关闭引导"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="h-1 bg-surface-100">
          <div
            className="h-full bg-gradient-to-r from-primary-500 to-accent-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-6 sm:p-8 text-center">
          {step.media && (
            <div className="mb-5 text-6xl leading-none select-none">
              {step.media.content}
            </div>
          )}
          <h2 className="text-2xl font-bold text-surface-900 mb-3">
            {step.title}
          </h2>
          <p className="text-surface-600 leading-relaxed mb-4">
            {step.description}
          </p>
          {step.highlight && (
            <div className="inline-block card px-4 py-2 text-sm font-medium text-primary-700 bg-primary-50 border-primary-100">
              💡 {step.highlight}
            </div>
          )}
        </div>

        <div className="px-6 sm:px-8 pb-6 sm:pb-8 space-y-4">
          <div className="flex justify-center gap-1.5">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === index
                    ? 'w-6 bg-primary-500'
                    : i < index
                    ? 'w-3 bg-primary-300'
                    : 'w-1.5 bg-surface-200'
                )}
                onClick={() => setIndex(i)}
                aria-label={`跳转到第 ${i + 1} 步`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              className={cn(
                'btn-ghost text-sm',
                !canPrev && 'invisible pointer-events-none'
              )}
              onClick={goPrev}
              disabled={!canPrev}
            >
              <ChevronLeft className="w-4 h-4" /> 上一步
            </button>
            <button
              type="button"
              className="btn-primary text-sm"
              onClick={goNext}
            >
              {canNext ? (
                <>
                  下一步 <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                step.actionLabel || '完成'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
