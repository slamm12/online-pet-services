-- Made-up shops for trying the website. These are the same sample shops as in the clickable demo.
-- The shops' email is Resend's own test address, which accepts everything.
-- Runs on a local copy. To load it into the test project, see README.md. Never load it into the real website.

insert into public.shops (id, name, code, description, questions, paused) values
  ('00000000-0000-4000-8000-000000000001', 'Happy Paws', 'HP', 'A calm grooming salon for dogs and cats.', '[
    {"id":"vax","question":"Are your pet''s vaccines up to date?","type":"choice","options":["Yes","No"],"required":true},
    {"id":"sick","question":"Any health problems or medicine?","type":"text","required":false},
    {"id":"bite","question":"Has your pet ever bitten someone?","type":"choice","options":["Yes","No"],"required":true},
    {"id":"touch","question":"Does your pet hate being touched anywhere?","type":"text","required":false},
    {"id":"last","question":"When was the last grooming?","type":"choice","options":["Recently","Long ago","Never"],"required":false},
    {"id":"cut","question":"Haircut you want, or anything else","type":"text","required":false}
  ]', false),
  ('00000000-0000-4000-8000-000000000002', 'Fluff Corner', 'FC', 'Neighborhood pet grooming.', '[
    {"id":"bite","question":"Has your pet ever bitten someone?","type":"choice","options":["Yes","No"],"required":true}
  ]', true);

insert into public.branches (id, shop_id, slug, name, address, phone, notice_email, info, email_message, hours, capacity, kg_max) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'happy-paws-makati', 'Makati', '12 Sample Street, Makati', '0900 000 0001', 'delivered@resend.dev',
   'Parking is behind the shop. Please bring your pet on a leash or in a carrier.', 'Please arrive 10 minutes early.',
   '[null,[540,1020],[540,1020],[540,1020],[540,1020],[540,1020],[540,1020]]', 1, 40),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 'happy-paws-cebu', 'Cebu', '8 Example Road, Cebu City', '0900 000 0002', 'delivered@resend.dev',
   'We are on the second floor, with an elevator.', 'Please arrive 10 minutes early.',
   '[[600,1140],[600,1140],[600,1140],[600,1140],[600,1140],[600,1140],[600,1140]]', 2, 40),
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000002', 'fluff-corner', 'Davao', '5 Placeholder Lane, Davao City', '0900 000 0004', 'delivered@resend.dev', '', '',
   '[null,[540,1020],[540,1020],[540,1020],[540,1020],[540,1020],[540,1020]]', 1, 40);

insert into public.services (branch_id, name, description, minutes, price_small, price_big, price_xl, knots_some, knots_heavy, position)
select b.id, s.* from public.branches b cross join (values
  ('Bath and dry', 'Shampoo, blow dry and brush.', 45, 400, 550, 700, 100, 250, 1),
  ('Full groom', 'Bath, haircut, nails and ears.', 60, 700, 900, 1200, 150, 350, 2),
  ('Nail trim', 'Nails trimmed and filed.', 15, 150, 150, 200, 0, 0, 3)
) s;

insert into public.extras (branch_id, name, price, minutes, position)
select b.id, 'Teeth cleaning', 200, 15, 1 from public.branches b;

-- Lunch break, every day.
insert into public.blocks (branch_id, starts_at, ends_at, repeats, reason)
select b.id, date_trunc('day', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila' + interval '12 hours',
  date_trunc('day', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila' + interval '13 hours', 'daily', 'Lunch'
from public.branches b;

-- The same colors as in the demo.
update public.shops set button_color = '#17594a' where code = 'HP';
update public.shops set button_color = '#7a3b12' where code = 'FC';

-- Made-up client details for the administrator's pages.
update private.clients c set owner_name = x.owner, mobile = x.mobile, email = x.email, best_time = x.best_time, second_name = x.second, second_mobile = x.second_mobile,
  facebook = x.facebook, client_since = private.today() - x.days, about = x.about
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'Sample Owner 1', '0900 000 0401', 'owner1@example.com', 'After 2 PM', 'Sample Partner 1', '0900 000 0411', 'facebook.com/happy-paws-sample', 36,
   'Two branches. Sample Owner 1 decides on prices, and Sample Partner 1 runs Cebu. Wants text messages when we have them.'),
  ('00000000-0000-4000-8000-000000000002'::uuid, 'Sample Owner 3', '0900 000 0403', 'owner3@example.com', 'Mornings', '', '', 'facebook.com/fluff-corner-sample', 40,
   'Paying late. Call before sending an email.')
) x(id, owner, mobile, email, best_time, second, second_mobile, facebook, days, about) where c.shop_id = x.id;
update private.plans p set in_trial = false, started_on = private.today() - 36, due_on = private.today() + 12, extra_branches = 1 where p.shop_id = '00000000-0000-4000-8000-000000000001';
update private.plans p set in_trial = false, started_on = private.today() - 40, due_on = private.today() - 9, paused_reason = 'Payment is late' where p.shop_id = '00000000-0000-4000-8000-000000000002';
