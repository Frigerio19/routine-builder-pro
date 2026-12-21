ALTER TABLE public.brand_settings 
ADD COLUMN muscle_groups text[] DEFAULT ARRAY['Pecho','Espalda','Hombros','Bíceps','Tríceps','Cuádriceps','Isquiotibiales','Glúteos','Core','Pantorrillas','Full Body'],
ADD COLUMN exercise_categories text[] DEFAULT ARRAY['Fuerza','Cardio','Movilidad','Activación','Estiramiento','Pliometría'];