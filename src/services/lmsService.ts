// Serviço LMS — trilhas, lições, quiz, progresso, ranking
import pb from '@/lib/pocketbase/client'
import type { LmsTrack, LmsLesson, LmsQuizQuestion, LmsProgress, LmsRankingRow } from '@/types'

export const lmsService = {
  // trilhas ativas (com lições aninhadas pro sequenciamento)
  async listTracks(): Promise<LmsTrack[]> {
    const tracks = await pb.collection('lms_tracks').getList(1, 100, {
      filter: "status = 'ativa'",
      sort: 'created',
    })
    const lessons = await pb.collection('lms_lessons').getFullList({
      filter: "status = 'ativa'",
      sort: 'order',
    })
    return tracks.items.map((t: any) => ({
      ...t,
      lessons: lessons.filter((l: any) => l.track === t.id),
    }))
  },

  async getProgress(): Promise<LmsProgress[]> {
    return pb.collection('lms_progress').getFullList({
      filter: 'user = "' + pb.authStore.model?.id + '"',
      sort: '-updated',
    })
  },

  async getQuiz(lessonId: string): Promise<LmsQuizQuestion[]> {
    const r = await pb.send('/backend/v1/lms/quiz/' + lessonId, { method: 'GET' })
    return r.items || []
  },

  async submitLesson(lessonId: string, answers: number[]) {
    return pb.send('/backend/v1/lms/submit-lesson', {
      method: 'POST',
      body: { lesson_id: lessonId, answers },
    })
  },

  async getRanking(): Promise<LmsRankingRow[]> {
    const r = await pb.send('/backend/v1/lms/ranking', { method: 'GET' })
    return r.ranking || []
  },

  // CRUD gestor
  async createTrack(data: Partial<LmsTrack>) {
    return pb.collection('lms_tracks').create(data)
  },
  async updateTrack(id: string, data: Partial<LmsTrack>) {
    return pb.collection('lms_tracks').update(id, data)
  },
  async deleteTrack(id: string) {
    return pb.collection('lms_tracks').delete(id)
  },
  async createLesson(data: Partial<LmsLesson>) {
    return pb.collection('lms_lessons').create(data)
  },
  async updateLesson(id: string, data: Partial<LmsLesson>) {
    return pb.collection('lms_lessons').update(id, data)
  },
  async deleteLesson(id: string) {
    return pb.collection('lms_lessons').delete(id)
  },
  async createQuiz(
    lessonId: string,
    questions: {
      question: string
      options: string[]
      correct_index: number
      explanation?: string
    }[],
  ) {
    // recria o quiz da lição (delete + create em lote)
    const olds = await pb.collection('lms_quizzes').getFullList({
      filter: 'lesson = "' + lessonId + '"',
    })
    for (const o of olds) {
      await pb.collection('lms_quizzes').delete(o.id)
    }
    for (const q of questions) {
      await pb.collection('lms_quizzes').create({ lesson: lessonId, ...q })
    }
  },
}
