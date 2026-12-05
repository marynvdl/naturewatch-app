-- A remove may name what it removes. Water's catalog block asks for the kind on remove,
-- such as {"kind": "reservoir"}, so a natural lake drawn as a reservoir loses only the reservoir.
-- layer_corrections_value_object still requires an object when a value is set.

alter table public.layer_corrections
  drop constraint layer_corrections_remove_no_value;

comment on column public.layer_corrections.value is
  'The values the catalog asks for on the action, such as {"share": 0.5}, {"level": 3, "surface": 1} or {"kind": "reservoir"}. Null when the action asks for none.';
