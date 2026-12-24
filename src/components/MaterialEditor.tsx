import { useRef, useState } from 'react'
import { useEditorStore } from '@stores/editorStore'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus, Trash2, Upload, Image as ImageIcon, Shapes } from 'lucide-react'
import { cn } from '@utils/index'
import { uploadApi } from '@api/index'
import type { MaterialLevel } from '@/types'
import { ShapeEditor } from './ShapeEditor'

function SortableLevelCard({
  level,
  index,
  isSelected,
  onSelect,
  onRemove,
}: {
  level: MaterialLevel
  index: number
  isSelected: boolean
  onSelect: () => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: index })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'card p-3 flex items-center gap-3 cursor-pointer transition-all',
        isSelected ? 'ring-2 ring-primary-500 bg-primary-50' : 'hover:bg-surface-50'
      )}
      onClick={onSelect}
    >
      <button
        type="button"
        className="cursor-grab active:cursor-grabbing text-surface-400 hover:text-surface-600 p-1 -ml-1"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-4 h-4" />
      </button>
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-inner flex-shrink-0"
        style={{ background: level.color || '#94a3b8' }}
      >
        {level.name?.[0] || index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-surface-900 truncate">{level.name}</div>
        <div className="text-xs text-surface-500">
          半径 {level.radius} · 得分 {level.score}
        </div>
      </div>
      <button
        type="button"
        className="btn-ghost !p-2 text-red-500 hover:bg-red-50 hover:text-red-600"
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  )
}

export function MaterialEditor() {
  const {
    currentPack,
    selectedLevelIndex,
    setPackName,
    setPackDescription,
    updateLevel,
    addLevel,
    removeLevel,
    swapLevels,
    setSelectedLevel,
    setThumbnail,
    setTags,
  } = useEditorStore()

  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const thumbFileRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) {
      swapLevels(active.id as number, over.id as number)
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || selectedLevelIndex === null) return
    setUploading(true)
    try {
      const res = await uploadApi.uploadImage(file)
      if (res.success && res.data) {
        updateLevel(selectedLevelIndex, { imageUrl: res.data.url })
      }
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res = await uploadApi.uploadImage(file)
      if (res.success && res.data) {
        setThumbnail(res.data.url)
      }
    } finally {
      setUploading(false)
      if (thumbFileRef.current) thumbFileRef.current.value = ''
    }
  }

  const selectedLevel =
    selectedLevelIndex !== null ? currentPack.levels?.[selectedLevelIndex] : null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
      <div className="lg:col-span-1 space-y-4">
        <div className="card p-4 space-y-3">
          <h3 className="font-semibold text-surface-900">素材包信息</h3>
          <div>
            <label className="label">名称</label>
            <input
              className="input"
              placeholder="如：水果大作战"
              value={currentPack.name || ''}
              onChange={(e) => setPackName(e.target.value)}
            />
          </div>
          <div>
            <label className="label">描述</label>
            <textarea
              className="input min-h-[80px] resize-y"
              placeholder="介绍一下你的素材包..."
              value={currentPack.description || ''}
              onChange={(e) => setPackDescription(e.target.value)}
            />
          </div>
          <div>
            <label className="label">标签（逗号分隔）</label>
            <input
              className="input"
              placeholder="水果, 可爱, 经典"
              value={(currentPack.tags || []).join(', ')}
              onChange={(e) =>
                setTags(
                  e.target.value
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean)
                )
              }
            />
          </div>
          <div>
            <label className="label">缩略图</label>
            <div
              className="border-2 border-dashed border-surface-300 rounded-xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-colors min-h-[140px]"
              onClick={() => thumbFileRef.current?.click()}
            >
              {currentPack.thumbnailUrl ? (
                <img
                  src={currentPack.thumbnailUrl}
                  alt="缩略图"
                  className="w-full max-h-[160px] object-cover rounded-lg"
                />
              ) : (
                <>
                  <ImageIcon className="w-8 h-8 text-surface-400" />
                  <span className="text-sm text-surface-500">
                    {uploading ? '上传中...' : '点击上传缩略图'}
                  </span>
                </>
              )}
            </div>
            <input
              ref={thumbFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleThumbnailUpload}
            />
          </div>
        </div>

        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-surface-900">等级列表</h3>
            <button
              type="button"
              className="btn-outline !px-2 !py-1 text-sm"
              onClick={addLevel}
            >
              <Plus className="w-4 h-4" /> 添加
            </button>
          </div>
          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1 scrollbar-thin">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={currentPack.levels?.map((_, i) => i) || []}
                strategy={verticalListSortingStrategy}
              >
                {currentPack.levels?.map((level, i) => (
                  <SortableLevelCard
                    key={i}
                    level={level}
                    index={i}
                    isSelected={selectedLevelIndex === i}
                    onSelect={() => setSelectedLevel(i)}
                    onRemove={() => removeLevel(i)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </div>
      </div>

      <div className="lg:col-span-2">
        <div className="card p-6 h-full">
          {selectedLevel ? (
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-lg flex-shrink-0"
                  style={{ background: selectedLevel.color || '#94a3b8' }}
                >
                  {selectedLevel.imageUrl ? (
                    <img
                      src={selectedLevel.imageUrl}
                      alt={selectedLevel.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    selectedLevel.name?.[0] || '?'
                  )}
                </div>
                <div>
                  <div className="text-xs text-surface-500">等级 {selectedLevel.level}</div>
                  <h3 className="text-xl font-bold text-surface-900">{selectedLevel.name}</h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">名称</label>
                  <input
                    className="input"
                    placeholder="樱桃、西瓜..."
                    value={selectedLevel.name}
                    onChange={(e) =>
                      updateLevel(selectedLevelIndex!, { name: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="label">颜色（无图时使用）</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      className="w-12 h-10 rounded-lg border border-surface-300 cursor-pointer"
                      value={selectedLevel.color || '#94a3b8'}
                      onChange={(e) =>
                        updateLevel(selectedLevelIndex!, { color: e.target.value })
                      }
                    />
                    <input
                      className="input flex-1"
                      placeholder="#E74040"
                      value={selectedLevel.color || ''}
                      onChange={(e) =>
                        updateLevel(selectedLevelIndex!, { color: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="label">半径（像素）</label>
                  <input
                    type="number"
                    className="input"
                    min={5}
                    max={200}
                    value={selectedLevel.radius}
                    onChange={(e) =>
                      updateLevel(selectedLevelIndex!, {
                        radius: parseInt(e.target.value, 10) || 10,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label">合成得分</label>
                  <input
                    type="number"
                    className="input"
                    min={0}
                    value={selectedLevel.score}
                    onChange={(e) =>
                      updateLevel(selectedLevelIndex!, {
                        score: parseInt(e.target.value, 10) || 0,
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="label">图像素材</label>
                <div
                  className="border-2 border-dashed border-surface-300 rounded-xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {selectedLevel.imageUrl ? (
                    <img
                      src={selectedLevel.imageUrl}
                      alt={selectedLevel.name}
                      className="w-32 h-32 object-contain rounded-xl"
                    />
                  ) : (
                    <Upload className="w-10 h-10 text-surface-400" />
                  )}
                  <span className="text-sm text-surface-500">
                    {uploading ? '上传中...' : '点击上传图像（建议正方形 PNG）'}
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                />
              </div>

              {/* 物理轮廓编辑器 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="label !mb-0 flex items-center gap-2">
                    <Shapes className="w-4 h-4 text-primary-500" />
                    物理碰撞轮廓
                  </label>
                  <span className="text-xs text-surface-400">
                    {selectedLevel.vertices && selectedLevel.vertices.length >= 3
                      ? `自定义多边形（${selectedLevel.vertices.length}个顶点）`
                      : '圆形（默认）'}
                  </span>
                </div>
                <ShapeEditor
                  imageUrl={selectedLevel.imageUrl}
                  vertices={selectedLevel.vertices || []}
                  onChange={(verts) =>
                    updateLevel(selectedLevelIndex!, {
                      vertices: verts.length >= 3 ? verts : undefined,
                    })
                  }
                  radius={selectedLevel.radius}
                  height={300}
                />
                <div className="mt-2 text-xs text-surface-400 space-y-1">
                  <p>• 拖拽蓝色圆点调整轮廓形状，使物理边界与物品一致</p>
                  <p>• 点击边附近可添加顶点，右键或双击顶点可删除（最少保留3个）</p>
                  <p>• 点击"重置圆形"恢复默认圆形碰撞体，"清除"则不使用自定义轮廓</p>
                  <p>• 轮廓越精确，游戏中物体堆叠和碰撞越真实</p>
                </div>
              </div>

              <div className="pt-4 border-t border-surface-200">
                <div className="text-sm font-medium text-surface-700 mb-3">实时预览</div>
                <div className="flex items-end gap-4 p-6 bg-surface-50 rounded-xl flex-wrap">
                  {currentPack.levels?.map((lvl, i) => (
                    <div
                      key={i}
                      className="rounded-full flex items-center justify-center text-white font-bold shadow-inner flex-shrink-0"
                      style={{
                        width: lvl.radius * 2,
                        height: lvl.radius * 2,
                        background: lvl.color || '#94a3b8',
                        fontSize: Math.max(10, lvl.radius * 0.5),
                      }}
                      title={lvl.name}
                    >
                      {lvl.imageUrl ? (
                        <img
                          src={lvl.imageUrl}
                          alt={lvl.name}
                          className="w-full h-full rounded-full object-cover"
                        />
                      ) : (
                        lvl.name?.[0] || '?'
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-xs text-surface-500">
                  合成路径：{currentPack.levels?.map((l) => l.name).join(' → ') || ''}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-surface-400">
              <ImageIcon className="w-16 h-16 mb-3 opacity-50" />
              <div className="text-lg font-medium">选择左侧等级进行编辑</div>
              <div className="text-sm mt-1">可拖拽调整合成顺序</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
