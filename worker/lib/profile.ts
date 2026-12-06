// Keeps the profile's current company and title in step with the newest current job in the career history.
export const syncCurrentRole = (db: D1Database, userId: string) =>
  db.prepare(`UPDATE profiles SET
      company = (SELECT company FROM careers WHERE user_id = ?1 AND end_year IS NULL ORDER BY start_year DESC, created_at DESC LIMIT 1),
      job_title = (SELECT title FROM careers WHERE user_id = ?1 AND end_year IS NULL ORDER BY start_year DESC, created_at DESC LIMIT 1)
    WHERE user_id = ?1`).bind(userId);

export const CARD_COLS = `u.id, u.first_name, u.last_name, u.role, p.grad_year, p.degree, p.major, p.headline, p.company, p.job_title, p.city, p.skills, p.open_to_mentor`;
