#!/bin/bash
# Contact sheets (12 frames a second at each second mark, and every frame of the first second) pushed to film-results
mkdir -p res && cp instrument.txt res/ 2>/dev/null
grep -E "FilmTest|Rupantar|AndroidRuntime|chromium" logcat.txt | tail -200 > res/log.txt
which montage >/dev/null || sudo apt-get install -y -qq imagemagick >/dev/null
for d in film/*/; do
  n=$(basename "$d"); ls "$d" | wc -l > "res/$n.count.txt"
  montage $(ls "$d"*.jpg | awk 'NR%20==10' | head -60) -resize 270x -tile 10x -geometry +4+4 "res/$n.jpg"
  montage $(ls "$d"*.jpg | head -30) -resize 180x -tile 15x -geometry +3+3 "res/$n-first.jpg"
  cp $(ls "$d"*.jpg | awk 'NR==100') "res/$n-full.jpg" 2>/dev/null
done
# Not a website: keep Vercel from trying to publish it
echo '{"git":{"deploymentEnabled":false}}' > res/vercel.json
cd res && git init -q -b film-results && git add -A && git -c user.name=film -c user.email=film@users.noreply.github.com commit -qm "Film results $GITHUB_SHA" && git push -qf "https://x-access-token:$TOKEN@github.com/$GITHUB_REPOSITORY.git" film-results
