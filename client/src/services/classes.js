import { supabase } from '../lib/supabase'

const run = async (query) => {
  const { data, error } = await query
  if (error) throw error
  return data
}

export const fetchClassList = () =>
  run(supabase.from('courses').select('id, title, level, lessons ( id, title, position )').order('title'))
export const fetchVideos = () => run(supabase.from('lesson_videos').select('*'))
export const fetchProgress = (userId) =>
  run(supabase.from('lesson_progress').select('lesson_id').eq('student_id', userId))
export const completeLesson = (id) => run(supabase.rpc('complete_lesson', { p: id }))
export const saveLessonVideo = (id, url, description, published) =>
  run(supabase.rpc('save_lesson_video', { p: id, p_url: url, p_description: description, p_published: published }))
export const fetchLessonActivities = () =>
  run(supabase.from('extra_activities').select('*').eq('active', true).not('lesson_id', 'is', null))
export const linkActivity = (activityId, lessonId) =>
  run(supabase.from('extra_activities').update({ lesson_id: lessonId }).eq('id', activityId))
