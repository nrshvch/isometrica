/**
 * The picture of a building as the view makes it (the view contract's
 * thumbnail: on 2D painted out of parts, client/compoundbuilding) - in a
 * square of sky, the card's, filled out as far as it goes.
 */
import { useEffect, useState } from "react";
import Data from "isometrica/data/buildings";
import { getClient, getHold, getView } from "../session";

export default function Preview({ code }) {
  var [url, setUrl] = useState(null);

  useEffect(
    function () {
      var data = Data[code],
        hold = getHold(),
        view = getView(),
        //the view's picture of it (view contract thumbnail), once it can
        made = hold && view ? hold.thumbnail(getClient(), view, code) : null,
        live = true;

      if (made === null) return;

      made.then(
        function (u) {
          if (live) setUrl(u);
        },
        function (e) {
          console.warn("No picture of " + data.name + ": " + e.message);
        },
      );

      return function () {
        live = false;
      };
    },
    [code],
  );

  return (
    <div className="relative aspect-square overflow-hidden rounded-[2px] bg-[radial-gradient(circle_at_50%_60%,var(--card)_0%,var(--inset)_80%)]">
      {url ? (
        <div
          className="pixelated absolute inset-[6%] bg-contain bg-center bg-no-repeat drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]"
          style={{ backgroundImage: "url('" + url + "')" }}
        />
      ) : (
        <div className="absolute inset-0 animate-pulse bg-card/40" />
      )}
    </div>
  );
}
