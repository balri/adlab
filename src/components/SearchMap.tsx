import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect, useRef } from "react";
import type { LabSummary, LatLng } from "../types";
import { Link } from "react-router-dom";
import LabMeta from "./LabMeta";
import { getBounds, radiusToZoom, statusMarker } from "../utils/mapUtils";

const mapWidth = 360;

interface Props {
	centre: LatLng;
	radius: number;
	labs: LabSummary[];
	searchCentre: LatLng | null;
	centreMapRequest?: number;
	distanceCentre?: LatLng | null;
	onUserMapMove: (centre: LatLng) => void;
}

function RecentreOnChange({
	centre,
	searchCentre,
	centreMapRequest,
	radius,
	labs,
	onUserMapMove,
}: {
	centre: LatLng;
	searchCentre: LatLng | null;
	centreMapRequest: number;
	radius: number;
	labs: LabSummary[];
	onUserMapMove: (centre: LatLng) => void;
}) {
	const map = useMap();

	const previousCentre = useRef<LatLng | null>(null);
	const previousRadius = useRef<number | null>(null);
	const previousLabs = useRef(labs);
	const previousSearchCentre = useRef(searchCentre);
	const previousCentreMapRequest = useRef(centreMapRequest);
	const userInteractionPending = useRef(false);

	useEffect(() => {
		const previousCentreValue = previousCentre.current;
		const initialCentre = previousCentreValue === null;
		const searchChanged =
			previousCentreValue === null ||
			previousCentreValue.latitude !== centre.latitude ||
			previousCentreValue.longitude !== centre.longitude ||
			previousRadius.current !== radius;
		const labsChanged = previousLabs.current !== labs;

		const bounds = getBounds(labs);
		if (bounds && (!searchChanged || initialCentre || labsChanged)) {
			map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
		} else if (searchChanged) {
			map.flyTo(
				[centre.latitude, centre.longitude],
				radiusToZoom(radius, centre.latitude, mapWidth),
			);
		}

		previousCentre.current = centre;
		previousRadius.current = radius;
		previousLabs.current = labs;
	}, [centre, labs, radius, map]);

	// Keep the form aligned with the settled map centre after any pan or zoom.
	useEffect(() => {
		let userInteractionTimeout: number | undefined;
		const markUserInteraction = () => {
			userInteractionPending.current = true;
			window.clearTimeout(userInteractionTimeout);
			userInteractionTimeout = window.setTimeout(() => {
				userInteractionPending.current = false;
			}, 1000);
		};
		const centreFromMap = () => {
			const mapCentre = map.getCenter();
			return {
				latitude: Number(mapCentre.lat.toFixed(6)),
				longitude: Number(mapCentre.lng.toFixed(6)),
			};
		};
		const handleMoveEnd = () => {
			const mapCentre = centreFromMap();

			if (userInteractionPending.current) {
				userInteractionPending.current = false;
				window.clearTimeout(userInteractionTimeout);
				onUserMapMove(mapCentre);
			}
		};
		const handleDragEnd = () => {
			onUserMapMove(centreFromMap());
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (
				[
					"+",
					"-",
					"=",
					"_",
					"ArrowLeft",
					"ArrowRight",
					"ArrowUp",
					"ArrowDown",
				].includes(event.key)
			) {
				markUserInteraction();
			}
		};
		const container = map.getContainer();
		container.addEventListener("wheel", markUserInteraction);
		container.addEventListener("dblclick", markUserInteraction);
		container.addEventListener("touchmove", markUserInteraction, {
			passive: true,
		});
		container.addEventListener("keydown", handleKeyDown);

		map.on("moveend", handleMoveEnd);
		map.on("dragend", handleDragEnd);

		return () => {
			map.off("moveend", handleMoveEnd);
			map.off("dragend", handleDragEnd);
			container.removeEventListener("wheel", markUserInteraction);
			container.removeEventListener("dblclick", markUserInteraction);
			container.removeEventListener("touchmove", markUserInteraction);
			container.removeEventListener("keydown", handleKeyDown);
			window.clearTimeout(userInteractionTimeout);
		};
	}, [map, onUserMapMove]);

	// Use My Location / other external search-centre change.
	useEffect(() => {
		if (!searchCentre) return;
		const searchCentreChanged =
			previousSearchCentre.current === null ||
			previousSearchCentre.current.latitude !== searchCentre.latitude ||
			previousSearchCentre.current.longitude !== searchCentre.longitude;
		previousSearchCentre.current = searchCentre;
		const centreMapRequested =
			previousCentreMapRequest.current !== centreMapRequest;
		previousCentreMapRequest.current = centreMapRequest;
		if (!searchCentreChanged && !centreMapRequested) return;

		const isDifferent =
			searchCentre.latitude !== map.getCenter().lat ||
			searchCentre.longitude !== map.getCenter().lng;
		if (centreMapRequested) {
			if (isDifferent) {
				map.flyTo(
					[searchCentre.latitude, searchCentre.longitude],
					radiusToZoom(radius, centre.latitude, mapWidth),
				);
			}
			return;
		}

		if (
			searchCentre.latitude === centre.latitude &&
			searchCentre.longitude === centre.longitude
		) {
			return;
		}

		if (isDifferent) {
			map.flyTo(
				[searchCentre.latitude, searchCentre.longitude],
				radiusToZoom(radius, centre.latitude, mapWidth),
			);
		}
	}, [
		searchCentre,
		centreMapRequest,
		map,
		centre.latitude,
		centre.longitude,
		radius,
	]);

	return null;
}

export default function SearchMap({
	centre,
	radius,
	labs,
	searchCentre,
	centreMapRequest = 0,
	distanceCentre = searchCentre,
	onUserMapMove,
}: Props) {
	const zoomLevel = radiusToZoom(radius, centre.latitude, mapWidth);

	return (
		<MapContainer
			center={[centre.latitude, centre.longitude]}
			zoom={zoomLevel}
			className="search-map"
		>
			<TileLayer
				attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
				url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
			/>
			<RecentreOnChange
				centre={centre}
				radius={radius}
				labs={labs}
				searchCentre={searchCentre}
				centreMapRequest={centreMapRequest}
				onUserMapMove={onUserMapMove}
			/>
			{labs.map((lab) => (
				<Marker
					key={lab.adventureGuid}
					position={[lab.location.latitude, lab.location.longitude]}
					icon={statusMarker({ lab })}
				>
					<Popup>
						<Link
							to={`/labs/${lab.adventureGuid}`}
							state={{ inAppNavigation: true }}
						>
							{lab.title}
						</Link>
						<LabMeta lab={lab} searchCentre={distanceCentre} />
					</Popup>
				</Marker>
			))}
		</MapContainer>
	);
}
