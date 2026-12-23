import { GhoulMealKey } from '../../../_abstract_model/dto/ghoul.dto';
import { ghoulForumPost } from './ghoul-forum-post.util';

const LABELS: Record<GhoulMealKey, string> = { hmeat: ':item_hmeat:', cadaver: 'C', bone_meat: 'O', devour: 'D', corpse: 'T', protection: 'P' };

describe('ghoulForumPost', (): void => {
    it('écrit une ligne par goule, avec les repas et la voracité obtenue', (): void => {
        const post: string = ghoulForumPost([
            { mention: '@AJO:1', day: { day: 40, before: 45, after: 20, meals: ['hmeat', 'corpse'], starving: false } },
            { mention: '@Bob:2', day: { day: 40, before: 25, after: 25, meals: [], starving: false } },
            { mention: '@Eve:3', day: { day: 40, before: 55, after: 55, meals: [], starving: true } }
        ], LABELS, 'Doit manger');

        expect(post).toBe([
            '@AJO:1 [b]45 %[/b] :arrowright: :item_hmeat: + T :arrowright: [b]20 %[/b]',
            '@Bob:2 [b]25 %[/b]',
            '@Eve:3 [b]55 %[/b] :warning: [bad]Doit manger[/bad]'
        ].join('\n'));
    });
});
